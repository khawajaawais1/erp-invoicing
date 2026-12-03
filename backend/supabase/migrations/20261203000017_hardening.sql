-- =============================================================================
-- 0017 · Hardening (Phase 8): RLS performance, privilege tightening, faster views
-- =============================================================================

-- ---------------------------------------------------------------- set-based RLS
-- Policies used is_org_member(organization_id) / has_org_role(organization_id, …), which
-- runs a membership lookup for EVERY row (≈10 s to list 50k invoices). These return the
-- caller's organization ids once; policies compare with `= any((select …)::uuid[])`, which
-- Postgres evaluates once per query (InitPlan). Same rules: active membership, active
-- non-deleted organization, role rank / role list (owner and admin always pass).
create or replace function public.member_org_ids(p_min_role public.org_role default 'viewer')
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(m.organization_id), '{}')
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.user_id = (select auth.uid()) and m.status = 'active' and o.status = 'active' and o.deleted_at is null
    and public.org_role_rank(m.role) >= public.org_role_rank(p_min_role);
$$;

create or replace function public.role_org_ids(p_roles public.org_role[])
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(m.organization_id), '{}')
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.user_id = (select auth.uid()) and m.status = 'active' and o.status = 'active' and o.deleted_at is null
    and (m.role in ('owner', 'admin') or m.role = any (p_roles));
$$;
revoke all on function public.member_org_ids(public.org_role) from public, anon;
revoke all on function public.role_org_ids(public.org_role[]) from public, anon;
grant execute on function public.member_org_ids(public.org_role) to authenticated;
grant execute on function public.role_org_ids(public.org_role[]) to authenticated;

-- Rewrite every policy expression that checks membership per row.
do $$
declare
  r record;
  v_qual text;
  v_check text;
  v_sql text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check from pg_policies
    where schemaname = 'public'
      and coalesce(qual, '') || coalesce(with_check, '') ~ '(is_org_member|has_org_role)\(organization_id'
  loop
    v_qual := r.qual;
    v_check := r.with_check;
    v_qual := regexp_replace(v_qual, 'is_org_member\(organization_id\)',
      '(organization_id = ANY ((SELECT public.member_org_ids(''viewer''::public.org_role))::uuid[]))', 'g');
    v_qual := regexp_replace(v_qual, 'is_org_member\(organization_id, (''[a-z]+''::org_role)\)',
      '(organization_id = ANY ((SELECT public.member_org_ids(\1))::uuid[]))', 'g');
    v_qual := regexp_replace(v_qual, 'has_org_role\(organization_id, (''\{[a-z,]*\}''::org_role\[\])\)',
      '(organization_id = ANY ((SELECT public.role_org_ids(\1))::uuid[]))', 'g');
    v_check := regexp_replace(v_check, 'is_org_member\(organization_id\)',
      '(organization_id = ANY ((SELECT public.member_org_ids(''viewer''::public.org_role))::uuid[]))', 'g');
    v_check := regexp_replace(v_check, 'is_org_member\(organization_id, (''[a-z]+''::org_role)\)',
      '(organization_id = ANY ((SELECT public.member_org_ids(\1))::uuid[]))', 'g');
    v_check := regexp_replace(v_check, 'has_org_role\(organization_id, (''\{[a-z,]*\}''::org_role\[\])\)',
      '(organization_id = ANY ((SELECT public.role_org_ids(\1))::uuid[]))', 'g');
    if coalesce(v_qual, '') || coalesce(v_check, '') ~ '(is_org_member|has_org_role)\(organization_id' then
      raise exception 'Policy %.% has a membership check this migration does not understand', r.tablename, r.policyname;
    end if;
    v_sql := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if v_qual is not null then v_sql := v_sql || format(' using (%s)', v_qual); end if;
    if v_check is not null then v_sql := v_sql || format(' with check (%s)', v_check); end if;
    execute v_sql;
  end loop;
end $$;

-- ---------------------------------------------------------------- invoice_list
-- "overdue" used org_today() per row; join the organization's time zone instead.
create or replace view public.invoice_list
with (security_invoker = true) as
select
  i.id, i.organization_id, i.kind, i.status, i.number, i.doc_date, i.due_date, i.party_id,
  coalesce(i.party_snapshot ->> 'name', p.name) as party_name, p.code::text as party_code,
  i.warehouse_id, i.supplier_reference, i.original_invoice_id, o.number as original_number,
  i.value_total, i.tax_total, i.withheld_total, i.grand_total, i.amount_paid, i.credited_total, i.balance,
  (select count(*) from public.invoice_lines l where l.invoice_id = i.id)::int as line_count,
  i.posted_at, i.created_at, i.updated_at,
  (i.due_date is not null and i.due_date < (now() at time zone og.timezone)::date
    and i.balance > 0 and i.status in ('posted', 'partially_paid')) as is_overdue
from public.invoices i
join public.organizations og on og.id = i.organization_id
join public.parties p on p.id = i.party_id
left join public.invoices o on o.id = i.original_invoice_id;

-- ---------------------------------------------------------------- dashboard
-- Receivables/payables in one pass instead of one party_outstanding() call per party.
create or replace function public.dashboard_summary(p_org_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cost boolean := public.report_can_view_cost(p_org_id);
  v_today date := public.org_today(p_org_id);
  v jsonb;
begin
  perform public.report_assert_member(p_org_id);
  with s as (select coalesce(sum(value), 0) v, coalesce(sum(total), 0) t, coalesce(sum(cost), 0) c,
                    count(distinct invoice_id) filter (where kind = 'sale') n
             from public.report_trade_lines(p_org_id, 'sales', p_from, p_to)),
  pu as (select coalesce(sum(value), 0) v, coalesce(sum(total), 0) t, count(distinct invoice_id) filter (where kind = 'purchase') n
         from public.report_trade_lines(p_org_id, 'purchases', p_from, p_to)),
  cash as (select
      coalesce(sum(amount) filter (where direction = 'receipt'), 0) r,
      coalesce(sum(amount) filter (where direction = 'payment'), 0) p
    from public.payments where organization_id = p_org_id and status = 'posted' and payment_date between p_from and p_to),
  -- per-party outstanding in one pass (same formula as party_outstanding())
  pb as (
    select p.id,
      (case when p.opening_balance_direction = 'receivable' then p.opening_balance else -p.opening_balance end)
      + coalesce(ib.b, 0) - coalesce(yb.b, 0) as o
    from public.parties p
    left join (select i.party_id, sum(case when i.kind = 'sale' then i.balance else -i.balance end) b
               from public.invoices i
               where i.organization_id = p_org_id and i.kind in ('sale', 'purchase') and i.status <> 'draft'
               group by i.party_id) ib on ib.party_id = p.id
    left join (select y.party_id, sum(case when y.direction = 'receipt' then y.unallocated else -y.unallocated end) b
               from public.payments y
               where y.organization_id = p_org_id and y.status = 'posted'
               group by y.party_id) yb on yb.party_id = p.id
    where p.organization_id = p_org_id
  ),
  bal as (select coalesce(sum(greatest(o, 0)), 0) recv, coalesce(sum(greatest(-o, 0)), 0) pay from pb),
  od as (select
      coalesce(sum(balance) filter (where kind = 'sale'), 0) recv,
      count(*) filter (where kind = 'sale')::int recv_n,
      coalesce(sum(balance) filter (where kind = 'purchase'), 0) pay
    from public.invoices
    where organization_id = p_org_id and status in ('posted', 'partially_paid') and balance > 0 and due_date < v_today),
  low as (select count(*)::int n from public.products pr join public.product_costs pc on pc.product_id = pr.id
          where pr.organization_id = p_org_id and pr.archived_at is null and pr.track_inventory
            and pr.reorder_level > 0 and pc.qty_on_hand <= pr.reorder_level),
  stock as (select coalesce(sum(qty_on_hand * avg_cost), 0) v from public.product_costs where organization_id = p_org_id)
  select jsonb_build_object(
    'sales', jsonb_build_object('value', round(s.v, 2), 'total', round(s.t, 2), 'count', s.n),
    'purchases', jsonb_build_object('value', round(pu.v, 2), 'total', round(pu.t, 2), 'count', pu.n),
    'received', round(cash.r, 2), 'paid', round(cash.p, 2),
    'receivables', round(bal.recv, 2), 'payables', round(bal.pay, 2),
    'overdueReceivables', round(od.recv, 2), 'overdueCount', od.recv_n, 'overduePayables', round(od.pay, 2),
    'lowStock', low.n,
    'grossProfit', case when v_cost then round(s.v - s.c, 2) end,
    'stockValue', case when v_cost then round(stock.v, 2) end,
    'canViewCost', v_cost
  ) into v
  from s, pu, cash, bal, od, low, stock;
  return v;
end;
$$;

-- ---------------------------------------------------------------- privileges
-- Internal helpers: called only from SECURITY DEFINER code (which runs as the owner).
revoke all on function public.org_today(uuid) from public, anon, authenticated;
revoke all on function public.is_period_closed(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------- indexes
-- Dashboard / stock queries filter product_costs by organization; org deletion cascades
-- through payment_allocations. (created_by/updated_by FKs stay unindexed on purpose:
-- they only matter when an auth user is deleted, and indexing them slows every write.)
create index if not exists product_costs_org_idx on public.product_costs (organization_id);
create index if not exists payment_allocations_org_idx on public.payment_allocations (organization_id, payment_id);
