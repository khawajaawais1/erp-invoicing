-- =============================================================================
-- 0015 · Reports & dashboard (Phase 6)
--   All figures come from posted documents (status <> 'draft'). Returns are netted:
--   credit notes count negative in sales, debit notes negative in purchases; a
--   cancelled invoice and its cancelling note therefore net to zero.
--   Cost and profit are returned only to roles allowed to see cost (owner, admin,
--   accountant, inventory); others get NULL in those columns.
--   Every function checks membership and raises 42501 for outsiders.
-- =============================================================================

create or replace function public.report_can_view_cost(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_org_role(p_org_id, '{accountant,inventory}');
$$;

create or replace function public.report_assert_member(p_org_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_org_member(p_org_id) then
    raise exception 'Not a member of this organization' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------- trade lines
-- One row per posted document line with its sign, for sales or purchases.
create or replace function public.report_trade_lines(p_org_id uuid, p_side text, p_from date, p_to date)
returns table (
  invoice_id uuid, kind public.invoice_kind, number text, doc_date date, party_id uuid, party_name text,
  party_ntn text, party_cnic text, line_id uuid, product_id uuid, product_name text, product_sku text,
  category_id uuid, hs_code text, unit_code text, qty_base numeric, value numeric, tax numeric, withheld numeric,
  total numeric, cost numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.kind, i.number, i.doc_date, i.party_id,
    coalesce(i.party_snapshot ->> 'name', p.name),
    coalesce(i.party_snapshot ->> 'ntn', p.ntn),
    coalesce(i.party_snapshot ->> 'cnic', p.cnic),
    l.id, l.product_id, coalesce(l.product_name, pr.name), coalesce(l.product_sku, pr.sku::text),
    pr.category_id, l.hs_code, bu.code::text,
    s.sign * l.qty_base, s.sign * l.value, s.sign * l.tax_total, s.sign * l.withheld_total, s.sign * l.line_total,
    s.sign * l.qty_base * coalesce(l.unit_cost, 0)
  from public.invoices i
  join public.invoice_lines l on l.invoice_id = i.id
  join public.parties p on p.id = i.party_id
  join public.products pr on pr.id = l.product_id
  join public.units bu on bu.id = pr.base_unit_id
  cross join lateral (select case when i.kind in ('credit_note', 'debit_note') then -1 else 1 end as sign) s
  where i.organization_id = p_org_id
    and i.status <> 'draft'
    and i.kind = any (case when p_side = 'sales' then array['sale', 'credit_note']::public.invoice_kind[]
                           else array['purchase', 'debit_note']::public.invoice_kind[] end)
    and (p_from is null or i.doc_date >= p_from)
    and (p_to is null or i.doc_date <= p_to);
$$;

-- Sales or purchases grouped by customer|supplier (party), product, category, hs_code or invoice.
create or replace function public.report_trade(p_org_id uuid, p_side text, p_from date, p_to date, p_group text)
returns table (
  key text, label text, sub text, qty numeric, unit text, doc_count integer,
  value numeric, tax numeric, total numeric, cost numeric, profit numeric, margin numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cost boolean := public.report_can_view_cost(p_org_id) and p_side = 'sales';
begin
  perform public.report_assert_member(p_org_id);
  if p_side not in ('sales', 'purchases') or p_group not in ('party', 'product', 'category', 'hs_code', 'invoice') then
    raise exception 'Unknown report option' using errcode = '22023';
  end if;
  return query
  with t as (select * from public.report_trade_lines(p_org_id, p_side, p_from, p_to)),
  g as (
    select
      case p_group
        when 'party' then t.party_id::text
        when 'product' then t.product_id::text
        when 'category' then coalesce(t.category_id::text, '-')
        when 'hs_code' then coalesce(t.hs_code, '-')
        else t.invoice_id::text end as k,
      t.*
    from t
  )
  select g.k,
    case p_group
      when 'party' then max(g.party_name)
      when 'product' then max(g.product_name)
      when 'category' then coalesce(max(c.name::text), 'Uncategorised')
      when 'hs_code' then coalesce(max(g.hs_code), 'No HS code')
      else max(g.number) end,
    case p_group
      when 'party' then max(coalesce(g.party_ntn, g.party_cnic))
      when 'product' then max(g.product_sku)
      when 'invoice' then max(g.party_name) || ' · ' || to_char(max(g.doc_date), 'YYYY-MM-DD')
      else null end,
    case when p_group = 'product' then sum(g.qty_base) end,
    case when p_group = 'product' then max(g.unit_code) end,
    count(distinct g.invoice_id)::int,
    round(sum(g.value), 2), round(sum(g.tax), 2), round(sum(g.total), 2),
    case when v_cost then round(sum(g.cost), 2) end,
    case when v_cost then round(sum(g.value) - sum(g.cost), 2) end,
    case when v_cost and sum(g.value) <> 0 then round((sum(g.value) - sum(g.cost)) / sum(g.value) * 100, 2) end
  from g
  left join public.categories c on p_group = 'category' and c.id::text = g.k
  group by g.k
  order by 9 desc nulls last, 2;
end;
$$;

-- ---------------------------------------------------------------- sales tax
-- Summary for the monthly return: output tax (sales − credit notes) and input tax
-- (purchases − debit notes) by tax and rate.
create or replace function public.report_sales_tax_summary(p_org_id uuid, p_from date, p_to date)
returns table (
  side text, code text, name text, treatment text, rate numeric, amount_per_unit numeric,
  taxable_value numeric, tax numeric, doc_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.report_assert_member(p_org_id);
  return query
  select
    case when i.kind in ('sale', 'credit_note') then 'output' else 'input' end,
    x.code, max(x.name), x.treatment::text, x.rate, x.amount_per_unit,
    round(sum(case when i.kind in ('credit_note', 'debit_note') then -l.value else l.value end), 2),
    round(sum(case when i.kind in ('credit_note', 'debit_note') then -x.amount else x.amount end), 2),
    count(distinct i.id)::int
  from public.invoice_line_taxes x
  join public.invoice_lines l on l.id = x.line_id
  join public.invoices i on i.id = x.invoice_id
  where i.organization_id = p_org_id and i.status <> 'draft' and i.kind <> 'quotation'
    and (p_from is null or i.doc_date >= p_from) and (p_to is null or i.doc_date <= p_to)
  group by 1, x.code, x.treatment, x.rate, x.amount_per_unit
  order by 1 desc, min(x.sort_order), x.code, x.rate;
end;
$$;

-- Invoice-wise detail (one row per line) for the return annexures.
create or replace function public.report_sales_tax_detail(p_org_id uuid, p_side text, p_from date, p_to date)
returns table (
  doc_date date, number text, kind text, party_name text, party_ntn text, party_cnic text, registered boolean,
  hs_code text, product_name text, qty numeric, unit text, value numeric, st_rate numeric, sales_tax numeric,
  further_tax numeric, other_tax numeric, withheld numeric, total numeric, fbr_invoice_number text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.report_assert_member(p_org_id);
  if p_side not in ('sales', 'purchases') then raise exception 'Unknown report option' using errcode = '22023'; end if;
  return query
  select i.doc_date, i.number, i.kind::text,
    coalesce(i.party_snapshot ->> 'name', p.name),
    coalesce(i.party_snapshot ->> 'ntn', p.ntn),
    coalesce(i.party_snapshot ->> 'cnic', p.cnic),
    coalesce(i.party_snapshot ->> 'taxStatus', p.tax_status::text) = 'registered',
    l.hs_code, l.product_name, s.sign * l.qty_base, bu.code::text, s.sign * l.value,
    (select x.rate from public.invoice_line_taxes x where x.line_id = l.id and x.code = 'ST' limit 1),
    s.sign * coalesce((select sum(x.amount) from public.invoice_line_taxes x where x.line_id = l.id and x.code = 'ST' and x.treatment <> 'withheld'), 0),
    s.sign * coalesce((select sum(x.amount) from public.invoice_line_taxes x where x.line_id = l.id and x.code = 'FT'), 0),
    s.sign * coalesce((select sum(x.amount) from public.invoice_line_taxes x
                       where x.line_id = l.id and x.code not in ('ST', 'FT') and x.treatment <> 'withheld'), 0),
    s.sign * l.withheld_total, s.sign * l.line_total, i.fbr_invoice_number
  from public.invoices i
  join public.invoice_lines l on l.invoice_id = i.id
  join public.parties p on p.id = i.party_id
  join public.products pr on pr.id = l.product_id
  join public.units bu on bu.id = pr.base_unit_id
  cross join lateral (select case when i.kind in ('credit_note', 'debit_note') then -1 else 1 end as sign) s
  where i.organization_id = p_org_id and i.status <> 'draft'
    and i.kind = any (case when p_side = 'sales' then array['sale', 'credit_note']::public.invoice_kind[]
                           else array['purchase', 'debit_note']::public.invoice_kind[] end)
    and (p_from is null or i.doc_date >= p_from) and (p_to is null or i.doc_date <= p_to)
  order by i.doc_date, i.number, l.line_no;
end;
$$;

-- ---------------------------------------------------------------- stock
-- Quantity and value at the end of p_as_of, from the ledger (inflows at cost,
-- outflows at the average then current), optionally for one warehouse.
create or replace function public.report_stock_valuation(p_org_id uuid, p_as_of date default null, p_warehouse_id uuid default null)
returns table (
  product_id uuid, sku text, name text, category text, unit text, qty numeric, avg_cost numeric, value numeric,
  reorder_level numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cost boolean := public.report_can_view_cost(p_org_id);
begin
  perform public.report_assert_member(p_org_id);
  return query
  select pr.id, pr.sku::text, pr.name, c.name::text, u.code::text,
    round(sum(m.qty), 6),
    case when v_cost and sum(m.qty) <> 0 then round(sum(m.qty * coalesce(m.unit_cost, 0)) / sum(m.qty), 4) end,
    case when v_cost then round(sum(m.qty * coalesce(m.unit_cost, 0)), 2) end,
    pr.reorder_level
  from public.stock_movements m
  join public.products pr on pr.id = m.product_id
  join public.units u on u.id = pr.base_unit_id
  left join public.categories c on c.id = pr.category_id
  where m.organization_id = p_org_id
    and m.movement_date <= coalesce(p_as_of, public.org_today(p_org_id))
    and (p_warehouse_id is null or m.warehouse_id = p_warehouse_id)
  group by pr.id, pr.sku, pr.name, c.name, u.code, pr.reorder_level
  having round(sum(m.qty), 6) <> 0
  order by pr.name;
end;
$$;

-- Opening / in / out / closing per product for a period.
create or replace function public.report_stock_movement(p_org_id uuid, p_from date, p_to date, p_warehouse_id uuid default null)
returns table (
  product_id uuid, sku text, name text, unit text, opening numeric, qty_in numeric, qty_out numeric, closing numeric,
  closing_value numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cost boolean := public.report_can_view_cost(p_org_id);
begin
  perform public.report_assert_member(p_org_id);
  return query
  select pr.id, pr.sku::text, pr.name, u.code::text,
    round(coalesce(sum(m.qty) filter (where m.movement_date < p_from), 0), 6),
    round(coalesce(sum(m.qty) filter (where m.movement_date >= p_from and m.qty > 0), 0), 6),
    round(coalesce(-sum(m.qty) filter (where m.movement_date >= p_from and m.qty < 0), 0), 6),
    round(sum(m.qty), 6),
    case when v_cost then round(sum(m.qty * coalesce(m.unit_cost, 0)), 2) end
  from public.stock_movements m
  join public.products pr on pr.id = m.product_id
  join public.units u on u.id = pr.base_unit_id
  where m.organization_id = p_org_id and m.movement_date <= p_to
    and (p_warehouse_id is null or m.warehouse_id = p_warehouse_id)
  group by pr.id, pr.sku, pr.name, u.code
  having coalesce(sum(m.qty) filter (where m.movement_date < p_from), 0) <> 0
      or count(*) filter (where m.movement_date >= p_from) > 0
  order by pr.name;
end;
$$;

-- Items in stock with no sale for at least p_days.
create or replace function public.report_slow_moving(p_org_id uuid, p_days integer default 90)
returns table (
  product_id uuid, sku text, name text, unit text, qty numeric, value numeric, last_sale date, days_since integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cost boolean := public.report_can_view_cost(p_org_id);
  v_today date := public.org_today(p_org_id);
begin
  perform public.report_assert_member(p_org_id);
  return query
  select pr.id, pr.sku::text, pr.name, u.code::text, pc.qty_on_hand,
    case when v_cost then round(pc.qty_on_hand * pc.avg_cost, 2) end,
    ls.d, (v_today - coalesce(ls.d, fs.d))::int
  from public.product_costs pc
  join public.products pr on pr.id = pc.product_id
  join public.units u on u.id = pr.base_unit_id
  left join lateral (select max(m.movement_date) as d from public.stock_movements m
                     where m.product_id = pr.id and m.movement_type = 'sale') ls on true
  left join lateral (select min(m.movement_date) as d from public.stock_movements m where m.product_id = pr.id) fs on true
  where pc.organization_id = p_org_id and pc.qty_on_hand > 0 and pr.archived_at is null
    and v_today - coalesce(ls.d, fs.d) >= greatest(p_days, 0)
  order by 8 desc, pr.name;
end;
$$;

-- ---------------------------------------------------------------- withholding
create or replace function public.report_withholding(p_org_id uuid, p_from date, p_to date, p_direction public.payment_direction default 'receipt')
returns table (
  payment_id uuid, number text, payment_date date, party_id uuid, party_name text, party_ntn text,
  method text, reference text, amount numeric, withheld numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.report_assert_member(p_org_id);
  return query
  select y.id, y.number, y.payment_date, y.party_id, p.name, coalesce(p.ntn, p.cnic), y.method::text, y.reference,
    y.amount, y.withheld_amount
  from public.payments y join public.parties p on p.id = y.party_id
  where y.organization_id = p_org_id and y.status = 'posted' and y.direction = p_direction and y.withheld_amount > 0
    and (p_from is null or y.payment_date >= p_from) and (p_to is null or y.payment_date <= p_to)
  order by y.payment_date, y.number;
end;
$$;

-- ---------------------------------------------------------------- dashboard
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
  bal as (select coalesce(sum(greatest(o, 0)), 0) recv, coalesce(sum(greatest(-o, 0)), 0) pay
          from (select public.party_outstanding(id) o from public.parties where organization_id = p_org_id) x),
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

-- Monthly net sales / purchases (value excl. tax) and cash received for the last p_months months.
create or replace function public.dashboard_trend(p_org_id uuid, p_months integer default 12)
returns table (month date, sales numeric, purchases numeric, received numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_end date := date_trunc('month', public.org_today(p_org_id))::date;
  v_start date := (v_end - make_interval(months => greatest(least(p_months, 36), 1) - 1))::date;
begin
  perform public.report_assert_member(p_org_id);
  return query
  with m as (select generate_series(v_start, v_end, interval '1 month')::date as mo),
  tl as (
    select date_trunc('month', i.doc_date)::date mo,
      sum(case when i.kind = 'sale' then i.value_total when i.kind = 'credit_note' then -i.value_total else 0 end) s,
      sum(case when i.kind = 'purchase' then i.value_total when i.kind = 'debit_note' then -i.value_total else 0 end) p
    from public.invoices i
    where i.organization_id = p_org_id and i.status <> 'draft' and i.doc_date >= v_start
    group by 1
  ),
  rc as (
    select date_trunc('month', y.payment_date)::date mo, sum(y.amount) r
    from public.payments y
    where y.organization_id = p_org_id and y.status = 'posted' and y.direction = 'receipt' and y.payment_date >= v_start
    group by 1
  )
  select m.mo, round(coalesce(tl.s, 0), 2), round(coalesce(tl.p, 0), 2), round(coalesce(rc.r, 0), 2)
  from m left join tl on tl.mo = m.mo left join rc on rc.mo = m.mo
  order by m.mo;
end;
$$;

-- ---------------------------------------------------------------- grants
revoke all on function public.report_trade_lines(uuid, text, date, date) from public, anon, authenticated;
revoke all on function public.report_assert_member(uuid) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'public.report_can_view_cost(uuid)',
    'public.report_trade(uuid, text, date, date, text)',
    'public.report_sales_tax_summary(uuid, date, date)',
    'public.report_sales_tax_detail(uuid, text, date, date)',
    'public.report_stock_valuation(uuid, date, uuid)',
    'public.report_stock_movement(uuid, date, date, uuid)',
    'public.report_slow_moving(uuid, integer)',
    'public.report_withholding(uuid, date, date, public.payment_direction)',
    'public.dashboard_summary(uuid, date, date)',
    'public.dashboard_trend(uuid, integer)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
