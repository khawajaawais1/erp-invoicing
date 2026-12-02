-- =============================================================================
-- 0010 · Stock ledger, weighted-average cost, defaults, plan limits, stock RPCs,
--        list views and bulk product import
-- =============================================================================

create trigger products_sync_base_unit
  after insert or update of base_unit_id on public.products
  for each row execute function public.tg_products_sync_base_unit();

-- MUST match MOVEMENT_TYPES in packages/shared/src/constants.ts
create type public.stock_movement_type as enum (
  'opening', 'adjustment', 'transfer_in', 'transfer_out',
  'purchase', 'purchase_return', 'sale', 'sale_return'
);

-- ---------------------------------------------------------------- stock_movements
-- Insert-only ledger. Current stock = SUM(qty). Never UPDATE or DELETE; correct
-- mistakes with a reversing movement. Quantities are signed, in BASE units.
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  product_id uuid not null,
  warehouse_id uuid not null,
  movement_type public.stock_movement_type not null,
  qty numeric(18, 6) not null check (qty <> 0),
  -- Cost per base unit. Inflows: what was paid. Outflows: the weighted average at
  -- the time (filled by trigger) — this is the COGS basis for profit reports.
  unit_cost numeric(18, 6) check (unit_cost >= 0),
  movement_date date not null default current_date,
  reason text check (char_length(reason) <= 300),
  reference_type text check (reference_type ~ '^[a-z_]{1,30}$'),
  reference_id uuid,
  transfer_group uuid,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  foreign key (organization_id, product_id) references public.products (organization_id, id) on delete restrict,
  foreign key (organization_id, warehouse_id) references public.warehouses (organization_id, id) on delete restrict,
  check (
    (movement_type in ('opening', 'purchase', 'sale_return', 'transfer_in') and qty > 0)
    or (movement_type in ('sale', 'purchase_return', 'transfer_out') and qty < 0)
    or movement_type = 'adjustment'
  )
);
create index stock_movements_product_idx on public.stock_movements (organization_id, product_id, movement_date desc);
create index stock_movements_warehouse_idx on public.stock_movements (organization_id, warehouse_id, movement_date desc);
create index stock_movements_date_idx on public.stock_movements (organization_id, movement_date desc, created_at desc);
create index stock_movements_reference_idx on public.stock_movements (reference_type, reference_id) where reference_id is not null;

-- ---------------------------------------------------------------- caches (trigger-maintained)
create table public.stock_levels (
  organization_id uuid not null,
  product_id uuid not null,
  warehouse_id uuid not null,
  qty numeric(18, 6) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (product_id, warehouse_id),
  foreign key (organization_id, product_id) references public.products (organization_id, id) on delete cascade,
  foreign key (organization_id, warehouse_id) references public.warehouses (organization_id, id) on delete cascade
);
create index stock_levels_org_idx on public.stock_levels (organization_id, warehouse_id);

-- Weighted average cost is tracked per PRODUCT across all warehouses.
create table public.product_costs (
  organization_id uuid not null,
  product_id uuid primary key,
  qty_on_hand numeric(18, 6) not null default 0,
  avg_cost numeric(18, 6) not null default 0 check (avg_cost >= 0),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, product_id) references public.products (organization_id, id) on delete cascade
);

-- Weighted average after an inflow. Mirrors weightedAverageCost() in
-- packages/shared/src/inventory.ts (parity is tested on both sides).
create or replace function public.weighted_average_cost(
  p_old_qty numeric, p_old_avg numeric, p_in_qty numeric, p_in_cost numeric
)
returns numeric
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when p_old_qty <= 0 then round(p_in_cost, 6)
    else round((p_old_qty * p_old_avg + p_in_qty * p_in_cost) / (p_old_qty + p_in_qty), 6)
  end;
$$;

-- Applies a movement to the caches. Locks the product_costs row so concurrent
-- movements for the same product serialise (correct averages, no lost updates).
create or replace function public.tg_stock_movement_apply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cost public.product_costs;
  v_level numeric;
  v_allow_negative boolean;
  v_track boolean;
begin
  select track_inventory into v_track from public.products where id = new.product_id;
  if not v_track then
    raise exception 'This product does not track inventory' using errcode = '22023';
  end if;

  insert into public.product_costs (organization_id, product_id)
  values (new.organization_id, new.product_id)
  on conflict (product_id) do nothing;
  select * into v_cost from public.product_costs where product_id = new.product_id for update;

  -- Cost: inflows that bring value (opening, purchase, sale return, adjustment up
  -- WITH a cost) move the average; everything else is valued at the current average.
  if new.qty > 0 and new.movement_type in ('opening', 'purchase', 'sale_return', 'adjustment') and new.unit_cost is not null then
    update public.product_costs
    set avg_cost = public.weighted_average_cost(v_cost.qty_on_hand, v_cost.avg_cost, new.qty, new.unit_cost),
        qty_on_hand = qty_on_hand + new.qty,
        updated_at = now()
    where product_id = new.product_id;
  else
    new.unit_cost := coalesce(new.unit_cost, v_cost.avg_cost);
    update public.product_costs
    set qty_on_hand = qty_on_hand + new.qty, updated_at = now()
    where product_id = new.product_id;
  end if;

  insert into public.stock_levels as l (organization_id, product_id, warehouse_id, qty)
  values (new.organization_id, new.product_id, new.warehouse_id, new.qty)
  on conflict (product_id, warehouse_id)
  do update set qty = l.qty + excluded.qty, updated_at = now()
  returning l.qty into v_level;

  if v_level < 0 then
    select allow_negative_stock into v_allow_negative from public.organizations where id = new.organization_id;
    if not v_allow_negative then
      raise exception 'Insufficient stock: this would leave % in the warehouse', v_level using errcode = 'P0013';
    end if;
  end if;

  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;
revoke all on function public.tg_stock_movement_apply() from public, anon, authenticated;

create trigger stock_movements_apply
  before insert on public.stock_movements
  for each row execute function public.tg_stock_movement_apply();

create or replace function public.tg_stock_movements_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Stock movements are immutable; record a reversing movement instead' using errcode = '42501';
end;
$$;
create trigger stock_movements_immutable
  before update or delete on public.stock_movements
  for each row execute function public.tg_stock_movements_immutable();

create trigger stock_movements_audit after insert on public.stock_movements
  for each row execute function public.tg_audit();

alter table public.stock_movements enable row level security;
alter table public.stock_levels enable row level security;
alter table public.product_costs enable row level security;
create policy stock_movements_select on public.stock_movements for select to authenticated
  using (public.is_org_member(organization_id));
create policy stock_levels_select on public.stock_levels for select to authenticated
  using (public.is_org_member(organization_id));
create policy product_costs_select on public.product_costs for select to authenticated
  using (public.is_org_member(organization_id));
-- Writes only through SECURITY DEFINER RPCs / triggers.
revoke insert, update, delete, truncate on public.stock_movements, public.stock_levels, public.product_costs
  from anon, authenticated;
revoke all on public.stock_movements, public.stock_levels, public.product_costs from anon;

-- ---------------------------------------------------------------- per-org defaults
create or replace function public.seed_organization_defaults(p_org_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.units (organization_id, code, name, dimension, factor, is_system) values
    (p_org_id, 'pcs', 'Pieces', 'count', 1, true),
    (p_org_id, 'dozen', 'Dozen', 'count', 12, true),
    (p_org_id, 'kg', 'Kilogram', 'mass', 1, true),
    (p_org_id, 'g', 'Gram', 'mass', 0.001, true),
    (p_org_id, 'ton', 'Metric ton', 'mass', 1000, true),
    (p_org_id, 'L', 'Liter', 'volume', 1, true),
    (p_org_id, 'ml', 'Milliliter', 'volume', 0.001, true),
    (p_org_id, 'm3', 'Cubic meter', 'volume', 1000, true),
    (p_org_id, 'gal', 'US gallon', 'volume', 3.785411784, true),
    (p_org_id, 'm', 'Meter', 'length', 1, true),
    (p_org_id, 'drum', 'Drum', 'count', 1, true),
    (p_org_id, 'carton', 'Carton', 'count', 1, true),
    (p_org_id, 'bag', 'Bag', 'count', 1, true),
    (p_org_id, 'can', 'Can', 'count', 1, true),
    (p_org_id, 'ibc', 'IBC tank', 'count', 1, true)
  on conflict (organization_id, code) do nothing;

  insert into public.warehouses (organization_id, code, name, is_default)
  select p_org_id, 'MAIN', 'Main warehouse', true
  where not exists (select 1 from public.warehouses where organization_id = p_org_id);
end;
$$;
revoke all on function public.seed_organization_defaults(uuid) from public, anon, authenticated;

create or replace function public.tg_organizations_seed_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.seed_organization_defaults(new.id);
  return null;
end;
$$;
revoke all on function public.tg_organizations_seed_defaults() from public, anon, authenticated;

create trigger organizations_seed_defaults
  after insert on public.organizations
  for each row execute function public.tg_organizations_seed_defaults();

-- Backfill organizations created before this migration.
select public.seed_organization_defaults(id) from public.organizations;

-- ---------------------------------------------------------------- plan limit
create or replace function public.tg_products_plan_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max int;
  v_count int;
begin
  -- Only new products and un-archiving count against the limit.
  if tg_op = 'UPDATE' and not (old.archived_at is not null and new.archived_at is null) then
    return new;
  end if;
  select p.max_products into v_max
  from public.organizations o join public.plans p on p.id = o.plan_id
  where o.id = new.organization_id;
  select count(*) into v_count from public.products
  where organization_id = new.organization_id and archived_at is null;
  if v_count >= v_max then
    raise exception 'Your plan allows % active products', v_max using errcode = 'P0011';
  end if;
  return new;
end;
$$;
revoke all on function public.tg_products_plan_limit() from public, anon, authenticated;
create trigger products_plan_limit before insert or update of archived_at on public.products
  for each row execute function public.tg_products_plan_limit();

-- ---------------------------------------------------------------- stock RPCs
-- Internal: resolve a quantity in any of the product's units to base units.
create or replace function public.to_base_qty(p_product_id uuid, p_unit_id uuid, p_qty numeric)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_factor numeric;
begin
  select factor into v_factor from public.product_units where product_id = p_product_id and unit_id = p_unit_id;
  if v_factor is null then
    raise exception 'This unit is not set up for the product' using errcode = '22023';
  end if;
  return round(p_qty * v_factor, 6);
end;
$$;
revoke all on function public.to_base_qty(uuid, uuid, numeric) from public, anon, authenticated;

create or replace function public.assert_stock_role(p_org_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_org_role(p_org_id, '{inventory}') then
    raise exception 'Only owners, admins and inventory staff can change stock' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.assert_stock_role(uuid) from public, anon, authenticated;

-- Opening stock. p_unit_cost is per p_unit_id (e.g. per drum); stored per base unit.
create or replace function public.record_opening_stock(
  p_org_id uuid, p_product_id uuid, p_warehouse_id uuid, p_qty numeric, p_unit_id uuid,
  p_unit_cost numeric, p_date date default current_date
)
returns public.stock_movements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base_qty numeric;
  v_mv public.stock_movements;
begin
  perform public.assert_stock_role(p_org_id);
  if p_qty <= 0 then raise exception 'Quantity must be positive' using errcode = '22023'; end if;
  if p_unit_cost is null or p_unit_cost < 0 then raise exception 'Enter the cost' using errcode = '22023'; end if;
  v_base_qty := public.to_base_qty(p_product_id, p_unit_id, p_qty);
  insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty, unit_cost, movement_date, reason)
  values (p_org_id, p_product_id, p_warehouse_id, 'opening', v_base_qty, round(p_unit_cost * p_qty / v_base_qty, 6), p_date, 'Opening stock')
  returning * into v_mv;
  return v_mv;
end;
$$;

-- Adjustment (count correction, damage, sample…). Positive or negative quantity.
-- For increases an optional cost per p_unit_id moves the average; otherwise the
-- current average is used.
create or replace function public.adjust_stock(
  p_org_id uuid, p_product_id uuid, p_warehouse_id uuid, p_qty numeric, p_unit_id uuid,
  p_reason text, p_unit_cost numeric default null, p_date date default current_date
)
returns public.stock_movements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base_qty numeric;
  v_mv public.stock_movements;
begin
  perform public.assert_stock_role(p_org_id);
  if p_qty = 0 then raise exception 'Quantity cannot be zero' using errcode = '22023'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Enter a reason' using errcode = '22023'; end if;
  v_base_qty := public.to_base_qty(p_product_id, p_unit_id, p_qty);
  insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty, unit_cost, movement_date, reason)
  values (
    p_org_id, p_product_id, p_warehouse_id, 'adjustment', v_base_qty,
    case when p_qty > 0 and p_unit_cost is not null then round(p_unit_cost * p_qty / v_base_qty, 6) end,
    p_date, trim(p_reason)
  )
  returning * into v_mv;
  return v_mv;
end;
$$;

-- Transfer between warehouses: two linked movements in one transaction.
create or replace function public.transfer_stock(
  p_org_id uuid, p_product_id uuid, p_from_warehouse_id uuid, p_to_warehouse_id uuid,
  p_qty numeric, p_unit_id uuid, p_reason text default null, p_date date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base_qty numeric;
  v_group uuid := gen_random_uuid();
begin
  perform public.assert_stock_role(p_org_id);
  if p_from_warehouse_id = p_to_warehouse_id then
    raise exception 'Choose two different warehouses' using errcode = '22023';
  end if;
  if p_qty <= 0 then raise exception 'Quantity must be positive' using errcode = '22023'; end if;
  v_base_qty := public.to_base_qty(p_product_id, p_unit_id, p_qty);
  insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty, movement_date, reason, transfer_group)
  values
    (p_org_id, p_product_id, p_from_warehouse_id, 'transfer_out', -v_base_qty, p_date, coalesce(nullif(trim(p_reason), ''), 'Transfer'), v_group),
    (p_org_id, p_product_id, p_to_warehouse_id, 'transfer_in', v_base_qty, p_date, coalesce(nullif(trim(p_reason), ''), 'Transfer'), v_group);
  return v_group;
end;
$$;

-- ---------------------------------------------------------------- list views
-- security_invoker: the views run with the CALLER's rights, so RLS applies.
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
  coalesce(pc.qty_on_hand, 0) as qty_on_hand,
  coalesce(pc.avg_cost, 0) as avg_cost,
  round(coalesce(pc.qty_on_hand, 0) * coalesce(pc.avg_cost, 0), 4) as stock_value,
  (p.track_inventory and p.reorder_level > 0 and coalesce(pc.qty_on_hand, 0) <= p.reorder_level) as is_low_stock
from public.products p
join public.units u on u.id = p.base_unit_id
left join public.categories c on c.id = p.category_id
left join public.brands b on b.id = p.brand_id
left join public.hs_codes h on h.id = p.hs_code_id
left join public.product_costs pc on pc.product_id = p.id;

create view public.stock_overview
with (security_invoker = true) as
select
  l.organization_id, l.product_id, l.warehouse_id,
  p.sku::text as sku, p.name as product_name, u.code::text as base_unit_code,
  w.code::text as warehouse_code, w.name as warehouse_name,
  l.qty, coalesce(pc.avg_cost, 0) as avg_cost,
  round(l.qty * coalesce(pc.avg_cost, 0), 4) as value,
  p.reorder_level, p.category_id, p.archived_at as product_archived_at, l.updated_at
from public.stock_levels l
join public.products p on p.id = l.product_id
join public.units u on u.id = p.base_unit_id
join public.warehouses w on w.id = l.warehouse_id
left join public.product_costs pc on pc.product_id = l.product_id;

create view public.stock_movement_list
with (security_invoker = true) as
select
  m.id, m.organization_id, m.product_id, m.warehouse_id, m.movement_type, m.qty, m.unit_cost,
  round(m.qty * coalesce(m.unit_cost, 0), 4) as value,
  m.movement_date, m.reason, m.reference_type, m.reference_id, m.transfer_group,
  m.created_at, m.created_by,
  p.sku::text as sku, p.name as product_name, u.code::text as base_unit_code,
  w.code::text as warehouse_code, w.name as warehouse_name,
  pr.full_name as created_by_name
from public.stock_movements m
join public.products p on p.id = m.product_id
join public.units u on u.id = p.base_unit_id
join public.warehouses w on w.id = m.warehouse_id
left join public.profiles pr on pr.id = m.created_by;

revoke all on public.product_list, public.stock_overview, public.stock_movement_list from anon;
grant select on public.product_list, public.stock_overview, public.stock_movement_list to authenticated;

-- ---------------------------------------------------------------- bulk import
-- NOTE: with search_path = '' a bare `=` between citext values resolves to the
-- text operator (case-SENSITIVE). Use operator(extensions.=) for citext columns.
-- Atomic upsert of products keyed by SKU. Rows are pre-validated in TypeScript
-- (preview); this function re-validates everything and fails the whole batch on
-- the first bad row, reporting its row number. Missing categories/brands are
-- created; HS codes and units must already exist.
-- Row keys: sku, name, description, barcode, category, brand, hs_code, base_unit,
--   tax_category, sale_rate, purchase_rate, retail_price, reorder_level,
--   pack_unit, pack_factor, opening_qty, opening_cost (per base unit)
create or replace function public.import_products(p_org_id uuid, p_rows jsonb, p_warehouse_id uuid default null)
returns table (created integer, updated integer, opening_movements integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  v_i int := 0;
  v_created int := 0;
  v_updated int := 0;
  v_opening int := 0;
  v_cat uuid;
  v_brand uuid;
  v_hs uuid;
  v_unit uuid;
  v_pack_unit uuid;
  v_product uuid;
  v_existing uuid;
  v_wh uuid;
begin
  if not public.has_org_role(p_org_id, '{inventory}') then
    raise exception 'Only owners, admins and inventory staff can import products' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'Nothing to import' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > 5000 then
    raise exception 'Import at most 5000 rows at a time' using errcode = '22023';
  end if;

  v_wh := coalesce(p_warehouse_id,
    (select id from public.warehouses where organization_id = p_org_id and is_default limit 1));

  for r in select * from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;
    begin
      v_cat := null; v_brand := null; v_hs := null; v_pack_unit := null;

      if nullif(r ->> 'category', '') is not null then
        select id into v_cat from public.categories
        where organization_id = p_org_id and parent_id is null and name operator(extensions.=) (r ->> 'category')::extensions.citext;
        if v_cat is null then
          insert into public.categories (organization_id, name) values (p_org_id, r ->> 'category') returning id into v_cat;
        end if;
      end if;
      if nullif(r ->> 'brand', '') is not null then
        insert into public.brands (organization_id, name) values (p_org_id, r ->> 'brand')
        on conflict (organization_id, name) do update set name = excluded.name
        returning id into v_brand;
      end if;
      if nullif(r ->> 'hs_code', '') is not null then
        select id into v_hs from public.hs_codes where organization_id = p_org_id and code = r ->> 'hs_code';
        if v_hs is null then raise exception 'HS code % does not exist', r ->> 'hs_code' using errcode = '22023'; end if;
      end if;
      select id into v_unit from public.units where organization_id = p_org_id and code operator(extensions.=) (r ->> 'base_unit')::extensions.citext;
      if v_unit is null then raise exception 'Unit % does not exist', r ->> 'base_unit' using errcode = '22023'; end if;

      select id into v_existing from public.products where organization_id = p_org_id and sku operator(extensions.=) (r ->> 'sku')::extensions.citext;
      if v_existing is null then
        insert into public.products (
          organization_id, sku, name, description, barcode, category_id, brand_id, hs_code_id, base_unit_id,
          tax_category, sale_rate, purchase_rate, retail_price, reorder_level
        ) values (
          p_org_id, r ->> 'sku', r ->> 'name', nullif(r ->> 'description', ''), nullif(r ->> 'barcode', ''),
          v_cat, v_brand, v_hs, v_unit,
          coalesce(nullif(r ->> 'tax_category', ''), 'standard')::public.tax_category,
          coalesce(nullif(r ->> 'sale_rate', '')::numeric, 0), coalesce(nullif(r ->> 'purchase_rate', '')::numeric, 0),
          nullif(r ->> 'retail_price', '')::numeric, coalesce(nullif(r ->> 'reorder_level', '')::numeric, 0)
        ) returning id into v_product;
        v_created := v_created + 1;
      else
        update public.products set
          name = r ->> 'name',
          description = coalesce(nullif(r ->> 'description', ''), description),
          barcode = coalesce(nullif(r ->> 'barcode', ''), barcode),
          category_id = coalesce(v_cat, category_id),
          brand_id = coalesce(v_brand, brand_id),
          hs_code_id = coalesce(v_hs, hs_code_id),
          base_unit_id = v_unit,
          tax_category = coalesce(nullif(r ->> 'tax_category', ''), tax_category::text)::public.tax_category,
          sale_rate = coalesce(nullif(r ->> 'sale_rate', '')::numeric, sale_rate),
          purchase_rate = coalesce(nullif(r ->> 'purchase_rate', '')::numeric, purchase_rate),
          retail_price = coalesce(nullif(r ->> 'retail_price', '')::numeric, retail_price),
          reorder_level = coalesce(nullif(r ->> 'reorder_level', '')::numeric, reorder_level),
          archived_at = null
        where id = v_existing;
        v_product := v_existing;
        v_updated := v_updated + 1;
      end if;

      if nullif(r ->> 'pack_unit', '') is not null then
        select id into v_pack_unit from public.units where organization_id = p_org_id and code operator(extensions.=) (r ->> 'pack_unit')::extensions.citext;
        if v_pack_unit is null then raise exception 'Unit % does not exist', r ->> 'pack_unit' using errcode = '22023'; end if;
        if v_pack_unit <> v_unit then
          insert into public.product_units (organization_id, product_id, unit_id, factor)
          values (p_org_id, v_product, v_pack_unit, (r ->> 'pack_factor')::numeric)
          on conflict (product_id, unit_id) do update set factor = excluded.factor;
        end if;
      end if;

      if coalesce(nullif(r ->> 'opening_qty', '')::numeric, 0) > 0 then
        if v_wh is null then raise exception 'No warehouse for opening stock' using errcode = '22023'; end if;
        insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty, unit_cost, reason, reference_type)
        values (p_org_id, v_product, v_wh, 'opening', (r ->> 'opening_qty')::numeric,
                coalesce(nullif(r ->> 'opening_cost', '')::numeric, nullif(r ->> 'purchase_rate', '')::numeric, 0),
                'Opening stock (import)', 'import');
        v_opening := v_opening + 1;
      end if;
    exception when others then
      raise exception 'Row %: %', v_i, sqlerrm using errcode = coalesce(nullif(sqlstate, 'P0001'), '22023');
    end;
  end loop;

  return query select v_created, v_updated, v_opening;
end;
$$;

-- ---------------------------------------------------------------- grants
revoke all on function public.record_opening_stock(uuid, uuid, uuid, numeric, uuid, numeric, date) from public, anon;
revoke all on function public.adjust_stock(uuid, uuid, uuid, numeric, uuid, text, numeric, date) from public, anon;
revoke all on function public.transfer_stock(uuid, uuid, uuid, uuid, numeric, uuid, text, date) from public, anon;
revoke all on function public.import_products(uuid, jsonb, uuid) from public, anon;
grant execute on function public.record_opening_stock(uuid, uuid, uuid, numeric, uuid, numeric, date) to authenticated;
grant execute on function public.adjust_stock(uuid, uuid, uuid, numeric, uuid, text, numeric, date) to authenticated;
grant execute on function public.transfer_stock(uuid, uuid, uuid, uuid, numeric, uuid, text, date) to authenticated;
grant execute on function public.import_products(uuid, jsonb, uuid) to authenticated;
revoke all on function public.weighted_average_cost(numeric, numeric, numeric, numeric) from public, anon;
grant execute on function public.weighted_average_cost(numeric, numeric, numeric, numeric) to authenticated;
