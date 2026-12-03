-- =============================================================================
-- 0021 · Operations role + cost hidden from sales/viewer in the database itself
-- =============================================================================
-- Operations = everything Inventory OR Sales may do (stock, products, purchases,
-- sales documents, manufacturing, vehicles), and sees cost. Not: payments, tax
-- rules, month closing, members, settings (those lists never name inventory/sales).
--
-- "Cost" = average cost / stock value, stock-movement costs, cost of goods on
-- invoice lines, production costs, and purchase documents. Readable only by
-- owner, admin, accountant, inventory, operations (= report_can_view_cost).
-- Every app user is the same Postgres role (authenticated), so per-role hiding is
-- done with RLS on separate rows/tables, never with column grants alone.
-- =============================================================================

-- ---------------------------------------------------------------- operations role
create or replace function public.org_role_rank(p_role public.org_role)
returns smallint
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case p_role
    when 'owner' then 100
    when 'admin' then 80
    when 'accountant' then 60
    when 'operations' then 50
    when 'sales' then 40
    when 'inventory' then 40
    when 'viewer' then 10
  end::smallint;
$$;

-- owner/admin pass every list; operations passes any list naming inventory or sales.
create or replace function public.has_org_role(p_org_id uuid, p_roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select r in ('owner', 'admin') or r = any (p_roles)
            or (r = 'operations' and p_roles && '{inventory,sales}'::public.org_role[])
     from (select public.current_org_role(p_org_id) as r) x
     where r is not null),
    false
  );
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
    and (m.role in ('owner', 'admin') or m.role = any (p_roles)
         or (m.role = 'operations' and p_roles && '{inventory,sales}'::public.org_role[]));
$$;

-- ---------------------------------------------------------------- average cost
drop policy product_costs_select on public.product_costs;
create policy product_costs_select on public.product_costs for select to authenticated
  using (organization_id = any ((select public.role_org_ids('{accountant,inventory}'::public.org_role[]))::uuid[]));

-- Quantities come from stock_levels (everyone); cost columns are NULL without cost rights.
drop view public.product_list;
create view public.product_list
with (security_invoker = true) as
select
  p.id, p.organization_id, p.sku::text as sku, p.barcode, p.name, p.description,
  p.category_id, c.name::text as category_name,
  p.brand_id, b.name::text as brand_name,
  p.hs_code_id, h.code as hs_code,
  p.base_unit_id, u.code::text as base_unit_code,
  p.tax_category, p.sale_rate, p.purchase_rate, p.retail_price, p.reorder_level,
  p.track_inventory, p.image_path, p.archived_at, p.created_at, p.updated_at,
  coalesce(q.qty, 0) as qty_on_hand,
  pc.avg_cost,
  round(coalesce(q.qty, 0) * pc.avg_cost, 4) as stock_value,
  (p.track_inventory and p.reorder_level > 0 and coalesce(q.qty, 0) <= p.reorder_level) as is_low_stock
from public.products p
join public.units u on u.id = p.base_unit_id
left join public.categories c on c.id = p.category_id
left join public.brands b on b.id = p.brand_id
left join public.hs_codes h on h.id = p.hs_code_id
left join lateral (select sum(l.qty) as qty from public.stock_levels l where l.product_id = p.id) q on true
left join public.product_costs pc on pc.product_id = p.id;

drop view public.stock_overview;
create view public.stock_overview
with (security_invoker = true) as
select
  l.organization_id, l.product_id, l.warehouse_id,
  p.sku::text as sku, p.name as product_name, u.code::text as base_unit_code,
  w.code::text as warehouse_code, w.name as warehouse_name,
  l.qty, pc.avg_cost,
  round(l.qty * pc.avg_cost, 4) as value,
  p.reorder_level, p.category_id, p.archived_at as product_archived_at, l.updated_at
from public.stock_levels l
join public.products p on p.id = l.product_id
join public.units u on u.id = p.base_unit_id
join public.warehouses w on w.id = l.warehouse_id
left join public.product_costs pc on pc.product_id = l.product_id;

-- ---------------------------------------------------------------- stock movement cost
-- Cost of each movement is copied to a side table that only cost roles can read;
-- the ledger's own unit_cost column is no longer granted to clients.
create table public.stock_movement_costs (
  movement_id uuid primary key references public.stock_movements (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  unit_cost numeric(18, 6)
);
create index stock_movement_costs_org_idx on public.stock_movement_costs (organization_id);
alter table public.stock_movement_costs enable row level security;
create policy stock_movement_costs_select on public.stock_movement_costs for select to authenticated
  using (organization_id = any ((select public.role_org_ids('{accountant,inventory}'::public.org_role[]))::uuid[]));
revoke all on public.stock_movement_costs from anon;
revoke insert, update, delete, truncate on public.stock_movement_costs from authenticated;
grant select on public.stock_movement_costs to authenticated;

insert into public.stock_movement_costs (movement_id, organization_id, unit_cost)
select id, organization_id, unit_cost from public.stock_movements;

create or replace function public.tg_stock_movement_cost_copy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.stock_movement_costs (movement_id, organization_id, unit_cost)
  values (new.id, new.organization_id, new.unit_cost);
  return null;
end;
$$;
revoke all on function public.tg_stock_movement_cost_copy() from public, anon, authenticated;
create trigger stock_movements_cost_copy after insert on public.stock_movements
  for each row execute function public.tg_stock_movement_cost_copy();

-- Grant every column except the listed ones (table-level SELECT would override).
create or replace function public.grant_select_except(p_table text, p_hidden text[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_cols text;
begin
  execute format('revoke select on public.%I from authenticated', p_table);
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into v_cols
  from information_schema.columns
  where table_schema = 'public' and table_name = p_table and column_name <> all (p_hidden);
  execute format('grant select (%s) on public.%I to authenticated', v_cols, p_table);
end;
$$;
revoke all on function public.grant_select_except(text, text[]) from public, anon, authenticated;

select public.grant_select_except('stock_movements', '{unit_cost}');
select public.grant_select_except('invoice_lines', '{unit_cost}');

drop view public.stock_movement_list;
create view public.stock_movement_list
with (security_invoker = true) as
select
  m.id, m.organization_id, m.product_id, m.warehouse_id, m.movement_type, m.qty, c.unit_cost,
  round(m.qty * c.unit_cost, 4) as value,
  m.movement_date, m.reason, m.reference_type, m.reference_id, m.transfer_group,
  m.created_at, m.created_by,
  p.sku::text as sku, p.name as product_name, u.code::text as base_unit_code,
  w.code::text as warehouse_code, w.name as warehouse_name,
  pr.full_name as created_by_name
from public.stock_movements m
join public.products p on p.id = m.product_id
join public.units u on u.id = p.base_unit_id
join public.warehouses w on w.id = m.warehouse_id
left join public.stock_movement_costs c on c.movement_id = m.id
left join public.profiles pr on pr.id = m.created_by;

revoke all on public.product_list, public.stock_overview, public.stock_movement_list from anon;
grant select on public.product_list, public.stock_overview, public.stock_movement_list to authenticated;

-- ---------------------------------------------------------------- production cost
select public.grant_select_except('production_orders', '{extra_cost,material_cost,total_cost,unit_cost}');
select public.grant_select_except('production_order_lines', '{unit_cost,cost}');

-- Cost figures of production orders the caller may see cost for.
create or replace function public.production_costs_visible()
returns table (order_id uuid, extra_cost numeric, material_cost numeric, total_cost numeric, unit_cost numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select po.id, po.extra_cost, po.material_cost, po.total_cost, po.unit_cost
  from public.production_orders po
  where po.organization_id = any (public.role_org_ids('{accountant,inventory}'::public.org_role[]));
$$;

create or replace function public.production_line_costs_visible(p_order_id uuid)
returns table (line_id uuid, unit_cost numeric, cost numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.unit_cost, l.cost
  from public.production_order_lines l
  where l.order_id = p_order_id
    and l.organization_id = any (public.role_org_ids('{accountant,inventory}'::public.org_role[]));
$$;

drop view public.production_order_list;
create view public.production_order_list
with (security_invoker = true) as
select po.id, po.organization_id, po.number, po.status, po.doc_date, po.product_id, p.sku::text as sku,
  p.name as product_name, po.recipe_id, r.version as recipe_version, po.output_qty, u.code::text as unit_code,
  po.qty_base, po.warehouse_id, w.name as warehouse_name, c.extra_cost, c.material_cost, c.total_cost,
  c.unit_cost, po.notes, po.created_at, po.completed_at, po.reversed_at,
  (select string_agg(cp.name, ', ' order by l.line_no) from public.production_order_lines l
   join public.products cp on cp.id = l.product_id where l.order_id = po.id and l.qty > 0) as materials
from public.production_orders po
join public.products p on p.id = po.product_id
join public.recipes r on r.id = po.recipe_id
join public.units u on u.id = po.output_unit_id
join public.warehouses w on w.id = po.warehouse_id
left join public.production_costs_visible() c on c.order_id = po.id;
revoke all on public.production_order_list from anon;
grant select on public.production_order_list to authenticated;

-- ---------------------------------------------------------------- purchase documents
-- Purchases and debit notes are cost data: sales staff and viewers don't see them.
drop policy invoices_select on public.invoices;
create policy invoices_select on public.invoices for select to authenticated
  using (
    organization_id = any ((select public.member_org_ids('viewer'::public.org_role))::uuid[])
    and (kind in ('sale', 'quotation', 'credit_note')
         or organization_id = any ((select public.role_org_ids('{accountant,inventory}'::public.org_role[]))::uuid[]))
  );
drop policy invoice_lines_select on public.invoice_lines;
create policy invoice_lines_select on public.invoice_lines for select to authenticated
  using (
    organization_id = any ((select public.member_org_ids('viewer'::public.org_role))::uuid[])
    and invoice_id in (select i.id from public.invoices i)
  );
drop policy invoice_line_taxes_select on public.invoice_line_taxes;
create policy invoice_line_taxes_select on public.invoice_line_taxes for select to authenticated
  using (
    organization_id = any ((select public.member_org_ids('viewer'::public.org_role))::uuid[])
    and invoice_id in (select i.id from public.invoices i)
  );

-- ---------------------------------------------------------------- grants
do $$
declare
  f text;
begin
  foreach f in array array['public.production_costs_visible()', 'public.production_line_costs_visible(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
