-- =============================================================================
-- 0016 · Monthly closing, activity log, document settings, platform admin (Phase 7)
-- =============================================================================

-- ---------------------------------------------------------------- periods
-- A row exists once a month has been closed (status 'closed'); reopening sets it
-- 'open' again. No row = open. Closed months reject anything dated in them that
-- changes the books: posting documents, stock movements, payments and voids.
create type public.period_status as enum ('open', 'closed');

create table public.accounting_periods (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  period_month date not null check (period_month = date_trunc('month', period_month)::date),
  status public.period_status not null default 'closed',
  closed_at timestamptz,
  closed_by uuid references auth.users (id) on delete set null,
  reopened_at timestamptz,
  reopened_by uuid references auth.users (id) on delete set null,
  reopen_reason text check (char_length(reopen_reason) <= 500),
  notes text check (char_length(notes) <= 2000),
  snapshot jsonb,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, period_month)
);
select public.attach_tenant_triggers('public.accounting_periods');
alter table public.accounting_periods enable row level security;
create policy accounting_periods_select on public.accounting_periods for select to authenticated
  using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.accounting_periods from anon, authenticated;
revoke all on public.accounting_periods from anon;

create or replace function public.is_period_closed(p_org_id uuid, p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.accounting_periods
    where organization_id = p_org_id and period_month = date_trunc('month', p_date)::date and status = 'closed'
  );
$$;

create or replace function public.assert_period_open(p_org_id uuid, p_date date)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_date is not null and public.is_period_closed(p_org_id, p_date) then
    raise exception '% is closed. Date it in an open month, or ask an owner or admin to reopen it.',
      to_char(p_date, 'FMMonth YYYY') using errcode = 'P0010';
  end if;
end;
$$;

-- posting (draft → posted/issued) of anything but quotations
create or replace function public.tg_invoices_period_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'draft' and new.status <> 'draft' and new.kind <> 'quotation' then
    perform public.assert_period_open(new.organization_id, new.doc_date);
  end if;
  return new;
end;
$$;
create trigger invoices_period_lock before update of status on public.invoices
  for each row execute function public.tg_invoices_period_lock();

create or replace function public.tg_stock_movements_period_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.assert_period_open(new.organization_id, new.movement_date);
  return new;
end;
$$;
-- "a_" so it runs before stock_movements_apply (triggers fire alphabetically)
create trigger a_stock_movements_period_lock before insert on public.stock_movements
  for each row execute function public.tg_stock_movements_period_lock();

create or replace function public.tg_payments_period_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or (old.status = 'posted' and new.status = 'void') then
    perform public.assert_period_open(new.organization_id, new.payment_date);
  end if;
  return new;
end;
$$;
create trigger a_payments_period_lock before insert or update of status on public.payments
  for each row execute function public.tg_payments_period_lock();

-- Figures for one month (used live in the overview and frozen into the snapshot).
create or replace function public.period_figures(p_org_id uuid, p_month date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with b as (select date_trunc('month', p_month)::date as f, (date_trunc('month', p_month) + interval '1 month - 1 day')::date as t),
  inv as (
    select
      coalesce(sum(case i.kind when 'sale' then i.value_total when 'credit_note' then -i.value_total else 0 end), 0) sales,
      coalesce(sum(case i.kind when 'purchase' then i.value_total when 'debit_note' then -i.value_total else 0 end), 0) purchases,
      coalesce(sum(case i.kind when 'sale' then i.tax_total when 'credit_note' then -i.tax_total else 0 end), 0) sales_tax,
      coalesce(sum(case i.kind when 'purchase' then i.tax_total when 'debit_note' then -i.tax_total else 0 end), 0) purchase_tax,
      count(*) filter (where i.status <> 'draft' and i.kind <> 'quotation') docs,
      count(*) filter (where i.status = 'draft' and i.kind <> 'quotation') drafts
    from public.invoices i, b
    where i.organization_id = p_org_id and i.doc_date between b.f and b.t
      and (i.status <> 'draft' or i.kind <> 'quotation')
  ),
  inv_posted as (
    select
      coalesce(sum(case i.kind when 'sale' then i.value_total when 'credit_note' then -i.value_total else 0 end), 0) sales,
      coalesce(sum(case i.kind when 'purchase' then i.value_total when 'debit_note' then -i.value_total else 0 end), 0) purchases,
      coalesce(sum(case i.kind when 'sale' then i.tax_total when 'credit_note' then -i.tax_total else 0 end), 0) sales_tax,
      coalesce(sum(case i.kind when 'purchase' then i.tax_total when 'debit_note' then -i.tax_total else 0 end), 0) purchase_tax
    from public.invoices i, b
    where i.organization_id = p_org_id and i.doc_date between b.f and b.t and i.status <> 'draft'
  ),
  pay as (
    select coalesce(sum(y.amount + y.withheld_amount) filter (where y.direction = 'receipt'), 0) received,
           coalesce(sum(y.amount + y.withheld_amount) filter (where y.direction = 'payment'), 0) paid
    from public.payments y, b
    where y.organization_id = p_org_id and y.status = 'posted' and y.payment_date between b.f and b.t
  ),
  stock as (
    select coalesce(sum(m.qty * coalesce(m.unit_cost, 0)), 0) v
    from public.stock_movements m, b where m.organization_id = p_org_id and m.movement_date <= b.t
  )
  select jsonb_build_object(
    'sales', round(ip.sales, 2), 'purchases', round(ip.purchases, 2),
    'salesTax', round(ip.sales_tax, 2), 'purchaseTax', round(ip.purchase_tax, 2),
    'received', round(pay.received, 2), 'paid', round(pay.paid, 2),
    'documents', inv.docs, 'drafts', inv.drafts,
    'stockValue', round(stock.v, 2)
  )
  from inv, inv_posted ip, pay, stock;
$$;
revoke all on function public.period_figures(uuid, date) from public, anon, authenticated;

create or replace function public.close_period(p_org_id uuid, p_month date, p_notes text default null)
returns public.accounting_periods
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_row public.accounting_periods;
begin
  if not public.has_org_role(p_org_id, '{}') then
    raise exception 'Only owners and admins can close a month' using errcode = '42501';
  end if;
  if (v_month + interval '1 month')::date > public.org_today(p_org_id) then
    raise exception 'You can close % once it has ended', to_char(v_month, 'FMMonth YYYY') using errcode = '22023';
  end if;
  if public.is_period_closed(p_org_id, v_month) then
    raise exception '% is already closed', to_char(v_month, 'FMMonth YYYY') using errcode = '22023';
  end if;
  insert into public.accounting_periods (organization_id, period_month, status, closed_at, closed_by, notes, snapshot)
  values (p_org_id, v_month, 'closed', now(), auth.uid(), nullif(trim(p_notes), ''),
          public.period_figures(p_org_id, v_month) || jsonb_build_object('closedAt', now()))
  on conflict (organization_id, period_month) do update set
    status = 'closed', closed_at = now(), closed_by = auth.uid(), notes = excluded.notes, snapshot = excluded.snapshot
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.reopen_period(p_org_id uuid, p_month date, p_reason text)
returns public.accounting_periods
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.accounting_periods;
begin
  if not public.has_org_role(p_org_id, '{}') then
    raise exception 'Only owners and admins can reopen a month' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Enter a reason for reopening' using errcode = '22023';
  end if;
  update public.accounting_periods
  set status = 'open', reopened_at = now(), reopened_by = auth.uid(), reopen_reason = trim(p_reason)
  where organization_id = p_org_id and period_month = date_trunc('month', p_month)::date and status = 'closed'
  returning * into v_row;
  if not found then raise exception 'That month is not closed' using errcode = '22023'; end if;
  return v_row;
end;
$$;

-- Months from the first activity (or the last p_months) up to the current month.
create or replace function public.period_overview(p_org_id uuid, p_months integer default 24)
returns table (
  period_month date, status text, figures jsonb, snapshot jsonb, closed_at timestamptz, closed_by_name text,
  reopened_at timestamptz, reopened_by_name text, reopen_reason text, notes text, can_close boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := public.org_today(p_org_id);
  v_end date := date_trunc('month', v_today)::date;
  v_first date;
begin
  if not public.is_org_member(p_org_id) then
    raise exception 'Not a member of this organization' using errcode = '42501';
  end if;
  select date_trunc('month', least(
    (select min(doc_date) from public.invoices where organization_id = p_org_id),
    (select min(payment_date) from public.payments where organization_id = p_org_id),
    (select min(movement_date) from public.stock_movements where organization_id = p_org_id),
    v_end))::date into v_first;
  v_first := greatest(v_first, (v_end - make_interval(months => greatest(least(p_months, 120), 1) - 1))::date);
  return query
  select m.mo, coalesce(ap.status::text, 'open'),
    public.period_figures(p_org_id, m.mo), ap.snapshot,
    case when ap.status = 'closed' then ap.closed_at end,
    case when ap.status = 'closed' then coalesce(pc.full_name, 'a former member') end,
    ap.reopened_at, pr.full_name, ap.reopen_reason, ap.notes,
    (m.mo + interval '1 month')::date <= v_today and coalesce(ap.status, 'open') = 'open'
  from generate_series(v_first, v_end, interval '1 month') g(d)
  cross join lateral (select g.d::date as mo) m
  left join public.accounting_periods ap on ap.organization_id = p_org_id and ap.period_month = m.mo
  left join public.profiles pc on pc.id = ap.closed_by
  left join public.profiles pr on pr.id = ap.reopened_by
  order by m.mo desc;
end;
$$;

-- ---------------------------------------------------------------- activity
-- Audit log for owners/admins with the actor's name/email and a readable label.
-- p_from / p_to are calendar dates in the organization's time zone (p_to inclusive).
create or replace function public.org_activity(
  p_org_id uuid, p_from date default null, p_to date default null, p_table text default null,
  p_actor uuid default null, p_action public.audit_action default null, p_search text default null,
  p_limit integer default 50, p_offset integer default 0
)
returns table (
  id bigint, at timestamptz, actor_id uuid, actor_name text, actor_email text, table_name text, row_id uuid,
  action public.audit_action, changed_columns text[], label text, before jsonb, after jsonb, total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text := coalesce((select o.timezone from public.organizations o where o.id = p_org_id), 'UTC');
begin
  if not (public.is_org_member(p_org_id, 'admin') or public.is_platform_admin()) then
    raise exception 'Only owners and admins can view activity' using errcode = '42501';
  end if;
  return query
  select a.id, a.at, a.actor_id, p.full_name, u.email::text, a.table_name, a.row_id, a.action,
    -- ignore bookkeeping columns in the "what changed" list
    array(select c from unnest(a.changed_columns) c where c not in ('updated_at', 'updated_by')),
    coalesce(
      a.after ->> 'number', a.before ->> 'number', a.after ->> 'name', a.before ->> 'name',
      a.after ->> 'code', a.before ->> 'code', a.after ->> 'sku', a.before ->> 'sku',
      to_char((coalesce(a.after, a.before) ->> 'period_month')::date, 'FMMonth YYYY')
    ),
    a.before, a.after,
    count(*) over ()
  from public.audit_logs a
  left join public.profiles p on p.id = a.actor_id
  left join auth.users u on u.id = a.actor_id
  where a.organization_id = p_org_id
    and (p_from is null or a.at >= (p_from::timestamp at time zone v_tz))
    and (p_to is null or a.at < ((p_to + 1)::timestamp at time zone v_tz))
    and (p_table is null or a.table_name = p_table)
    and (p_actor is null or a.actor_id = p_actor)
    and (p_action is null or a.action = p_action)
    and (p_search is null or coalesce(a.after, a.before)::text ilike '%' || p_search || '%')
    -- hide noisy internal rows
    and a.table_name not in ('stock_levels', 'product_costs')
  order by a.at desc, a.id desc
  limit least(greatest(p_limit, 1), 500) offset greatest(p_offset, 0);
end;
$$;

-- ---------------------------------------------------------------- document settings
create or replace function public.save_document_settings(p_org_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := '{}'::jsonb;
  k text;
begin
  if not public.has_org_role(p_org_id, '{}') then
    raise exception 'Only owners and admins can change document settings' using errcode = '42501';
  end if;
  foreach k in array array['saleTerms', 'quotationTerms', 'saleNotes', 'footer', 'bankDetails'] loop
    if char_length(coalesce(p ->> k, '')) > 2000 then
      raise exception '% is too long (2,000 characters max)', k using errcode = '22023';
    end if;
    v := v || jsonb_build_object(k, nullif(trim(coalesce(p ->> k, '')), ''));
  end loop;
  update public.organizations set settings = settings || jsonb_build_object('documents', v) where id = p_org_id;
  return v;
end;
$$;

-- ---------------------------------------------------------------- platform admin
create or replace function public.admin_assert()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Platform admins only' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.admin_tenants()
returns table (
  id uuid, name text, slug text, status public.org_status, created_at timestamptz,
  plan_id uuid, plan_code text, plan_name text,
  owner_email text, members integer, max_users integer,
  products integer, max_products integer,
  invoices_this_month integer, max_invoices_per_month integer,
  storage_mb numeric, max_storage_mb integer,
  last_activity timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_assert();
  return query
  select o.id, o.name, o.slug::text, o.status, o.created_at, pl.id, pl.code, pl.name,
    (select u.email::text from public.organization_members m join auth.users u on u.id = m.user_id
      where m.organization_id = o.id and m.role = 'owner' order by m.created_at limit 1),
    (select count(*)::int from public.organization_members m where m.organization_id = o.id and m.status = 'active'),
    pl.max_users,
    (select count(*)::int from public.products p where p.organization_id = o.id and p.archived_at is null),
    pl.max_products,
    (select count(*)::int from public.invoices i where i.organization_id = o.id and i.kind = 'sale' and i.number is not null
      and date_trunc('month', i.doc_date) = date_trunc('month', public.org_today(o.id))),
    pl.max_invoices_per_month,
    round(coalesce((select sum(coalesce((s.metadata ->> 'size')::bigint, 0)) from storage.objects s
      where s.bucket_id = 'org-assets' and s.name like o.id::text || '/%'), 0) / 1048576.0, 2),
    pl.max_storage_mb,
    (select max(a.at) from public.audit_logs a where a.organization_id = o.id)
  from public.organizations o
  join public.plans pl on pl.id = o.plan_id
  where o.deleted_at is null
  order by o.created_at desc;
end;
$$;

create or replace function public.admin_set_org_status(p_org_id uuid, p_status public.org_status)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare v public.organizations;
begin
  perform public.admin_assert();
  update public.organizations set status = p_status where id = p_org_id and deleted_at is null returning * into v;
  if not found then raise exception 'Organization not found' using errcode = 'P0002'; end if;
  return v;
end;
$$;

create or replace function public.admin_set_org_plan(p_org_id uuid, p_plan_id uuid)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare v public.organizations;
begin
  perform public.admin_assert();
  if not exists (select 1 from public.plans where id = p_plan_id) then
    raise exception 'Plan not found' using errcode = 'P0002';
  end if;
  update public.organizations set plan_id = p_plan_id where id = p_org_id and deleted_at is null returning * into v;
  if not found then raise exception 'Organization not found' using errcode = 'P0002'; end if;
  return v;
end;
$$;

-- p_id null → create a plan; otherwise update it.
create or replace function public.admin_save_plan(
  p_code text, p_name text, p_max_users integer, p_max_products integer,
  p_max_invoices_per_month integer, p_max_storage_mb integer, p_is_default boolean default false, p_id uuid default null
)
returns public.plans
language plpgsql
security definer
set search_path = ''
as $$
declare v public.plans;
begin
  perform public.admin_assert();
  if p_is_default then
    update public.plans set is_default = false where is_default and id is distinct from p_id;
  end if;
  if p_id is null then
    insert into public.plans (code, name, max_users, max_products, max_invoices_per_month, max_storage_mb, is_default)
    values (lower(trim(p_code)), trim(p_name), p_max_users, p_max_products, p_max_invoices_per_month, p_max_storage_mb, p_is_default)
    returning * into v;
  else
    update public.plans set code = lower(trim(p_code)), name = trim(p_name), max_users = p_max_users,
      max_products = p_max_products, max_invoices_per_month = p_max_invoices_per_month,
      max_storage_mb = p_max_storage_mb, is_default = p_is_default
    where id = p_id returning * into v;
    if not found then raise exception 'Plan not found' using errcode = 'P0002'; end if;
  end if;
  if not exists (select 1 from public.plans where is_default) then
    raise exception 'One plan must stay the default for new organizations' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- Creates an organization owned by an existing user (they must have signed up).
create or replace function public.admin_create_organization(p_name text, p_slug text, p_owner_email text, p_plan_id uuid default null)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_org public.organizations;
begin
  perform public.admin_assert();
  select u.id into v_owner from auth.users u where lower(u.email::text) = lower(trim(p_owner_email));
  if v_owner is null then
    raise exception 'No account with that email. Ask them to sign up first.' using errcode = 'P0002';
  end if;
  insert into public.organizations (name, slug, plan_id, settings, onboarding_completed)
  values (
    trim(p_name), lower(trim(p_slug)),
    coalesce(p_plan_id, (select id from public.plans where is_default limit 1)),
    jsonb_build_object('default_sales_tax_rate', 18, 'default_further_tax_rate', 4),
    true
  ) returning * into v_org;
  insert into public.organization_members (organization_id, user_id, role) values (v_org.id, v_owner, 'owner');
  return v_org;
end;
$$;

create or replace function public.admin_list_plans()
returns setof public.plans
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_assert();
  return query select * from public.plans order by max_users, code;
end;
$$;

-- ---------------------------------------------------------------- grants
revoke all on function public.assert_period_open(uuid, date) from public, anon, authenticated;
revoke all on function public.admin_assert() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'public.is_period_closed(uuid, date)',
    'public.close_period(uuid, date, text)',
    'public.reopen_period(uuid, date, text)',
    'public.period_overview(uuid, integer)',
    'public.org_activity(uuid, date, date, text, uuid, public.audit_action, text, integer, integer)',
    'public.save_document_settings(uuid, jsonb)',
    'public.admin_tenants()',
    'public.admin_set_org_status(uuid, public.org_status)',
    'public.admin_set_org_plan(uuid, uuid)',
    'public.admin_save_plan(text, text, integer, integer, integer, integer, boolean, uuid)',
    'public.admin_create_organization(text, text, text, uuid)',
    'public.admin_list_plans()'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
