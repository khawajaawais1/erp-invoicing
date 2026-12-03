-- =============================================================================
-- 0019 · Manufacturing (Phase 9)
--   recipes (bill of materials) with versions, production orders (draft → completed
--   → reversed), costing from the weighted-average ledger plus extra costs, reports.
-- =============================================================================
-- A production order is one transaction on completion: materials leave stock
-- (production_out, valued at the current average), the finished product enters
-- stock (production_in) at cost = materials + extra costs, a gap-free PRD number is
-- assigned. Any failure (short stock, closed month) rolls everything back.
-- Reversal never edits history: it writes the opposite movements.
-- =============================================================================

-- ---------------------------------------------------------------- ledger rules
alter table public.stock_movements drop constraint stock_movements_check;
alter table public.stock_movements add constraint stock_movements_check check (
  (movement_type in ('opening', 'purchase', 'sale_return', 'transfer_in', 'production_in') and qty > 0)
  or (movement_type in ('sale', 'purchase_return', 'transfer_out', 'production_out') and qty < 0)
  or movement_type = 'adjustment'
);

-- production_in brings value in (made goods at their production cost; materials put
-- back at what they were taken out for), so it moves the weighted average.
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

  if new.qty > 0 and new.movement_type in ('opening', 'purchase', 'sale_return', 'adjustment', 'production_in')
     and new.unit_cost is not null then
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

-- ---------------------------------------------------------------- recipes
-- One recipe = what goes into output_qty of a product. Editing a recipe that has
-- been used creates a new version; the old one stays (inactive) for history.
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null,
  version integer not null default 1 check (version between 1 and 10000),
  output_qty numeric(18, 6) not null check (output_qty > 0),
  output_unit_id uuid not null,
  output_factor numeric(24, 12) not null check (output_factor > 0),
  output_qty_base numeric(18, 6) not null check (output_qty_base > 0),
  is_active boolean not null default true,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, product_id, version),
  foreign key (organization_id, product_id) references public.products (organization_id, id) on delete restrict,
  foreign key (organization_id, output_unit_id) references public.units (organization_id, id) on delete restrict
);
create unique index recipes_one_active on public.recipes (organization_id, product_id) where is_active;
create index recipes_product_idx on public.recipes (organization_id, product_id, version desc);
select public.attach_tenant_triggers('public.recipes');

create table public.recipe_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  recipe_id uuid not null,
  line_no smallint not null check (line_no between 1 and 200),
  product_id uuid not null,
  unit_id uuid not null,
  qty numeric(18, 6) not null check (qty > 0),
  unit_factor numeric(24, 12) not null check (unit_factor > 0),
  qty_base numeric(18, 6) not null check (qty_base > 0),
  wastage_pct numeric(5, 2) not null default 0 check (wastage_pct >= 0 and wastage_pct < 100),
  notes text check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (recipe_id, line_no),
  unique (recipe_id, product_id),
  foreign key (organization_id, recipe_id) references public.recipes (organization_id, id) on delete cascade,
  foreign key (organization_id, product_id) references public.products (organization_id, id) on delete restrict,
  foreign key (organization_id, unit_id) references public.units (organization_id, id) on delete restrict
);
create index recipe_lines_component_idx on public.recipe_lines (organization_id, product_id);
create trigger recipe_lines_audit_columns before insert or update on public.recipe_lines
  for each row execute function public.tg_set_audit_columns();
create trigger recipe_lines_lock_org before update on public.recipe_lines
  for each row execute function public.tg_lock_organization_id();

-- ---------------------------------------------------------------- production orders
create type public.production_status as enum ('draft', 'completed', 'reversed');

create table public.production_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  number text,
  status public.production_status not null default 'draft',
  recipe_id uuid not null,
  product_id uuid not null,
  warehouse_id uuid not null,
  doc_date date not null,
  output_qty numeric(18, 6) not null check (output_qty > 0),
  output_unit_id uuid not null,
  unit_factor numeric(24, 12) not null check (unit_factor > 0),
  qty_base numeric(18, 6) not null check (qty_base > 0),
  notes text check (char_length(notes) <= 2000),
  -- costing (filled on completion; extra_cost follows the cost lines while a draft)
  extra_cost numeric(18, 4) not null default 0 check (extra_cost >= 0),
  material_cost numeric(18, 4),
  total_cost numeric(18, 4),
  unit_cost numeric(18, 6),
  completed_at timestamptz,
  completed_by uuid references auth.users (id) on delete set null,
  reversed_at timestamptz,
  reversed_by uuid references auth.users (id) on delete set null,
  reverse_date date,
  reverse_reason text check (char_length(reverse_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  foreign key (organization_id, recipe_id) references public.recipes (organization_id, id) on delete restrict,
  foreign key (organization_id, product_id) references public.products (organization_id, id) on delete restrict,
  foreign key (organization_id, warehouse_id) references public.warehouses (organization_id, id) on delete restrict,
  foreign key (organization_id, output_unit_id) references public.units (organization_id, id) on delete restrict,
  check ((status = 'draft') = (number is null)),
  check (status = 'draft' or (material_cost is not null and total_cost is not null and unit_cost is not null))
);
create unique index production_orders_number_unique on public.production_orders (organization_id, number) where number is not null;
create index production_orders_list_idx on public.production_orders (organization_id, doc_date desc, created_at desc);
create index production_orders_product_idx on public.production_orders (organization_id, product_id, doc_date desc);
create index production_orders_recipe_idx on public.production_orders (recipe_id);
select public.attach_tenant_triggers('public.production_orders');

-- Materials: planned_qty comes from the recipe (scaled, with wastage); qty is what is
-- actually used and may be changed while a draft. Quantities in the line's unit.
create table public.production_order_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  order_id uuid not null,
  line_no smallint not null check (line_no between 1 and 200),
  product_id uuid not null,
  unit_id uuid not null,
  unit_factor numeric(24, 12) not null check (unit_factor > 0),
  planned_qty numeric(18, 6) check (planned_qty >= 0),
  qty numeric(18, 6) not null check (qty >= 0),
  qty_base numeric(18, 6) not null check (qty_base >= 0),
  unit_cost numeric(18, 6),                -- per base unit, at completion
  cost numeric(18, 4),                     -- qty_base × unit_cost, at completion
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (order_id, line_no),
  unique (order_id, product_id),
  foreign key (organization_id, order_id) references public.production_orders (organization_id, id) on delete cascade,
  foreign key (organization_id, product_id) references public.products (organization_id, id) on delete restrict,
  foreign key (organization_id, unit_id) references public.units (organization_id, id) on delete restrict
);
create index production_order_lines_order_idx on public.production_order_lines (order_id, line_no);
create index production_order_lines_product_idx on public.production_order_lines (organization_id, product_id);
create trigger production_order_lines_audit_columns before insert or update on public.production_order_lines
  for each row execute function public.tg_set_audit_columns();
create trigger production_order_lines_lock_org before update on public.production_order_lines
  for each row execute function public.tg_lock_organization_id();

-- Extra costs (labour, electricity, packing…) added to the finished product's cost.
create table public.production_order_costs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  order_id uuid not null,
  line_no smallint not null check (line_no between 1 and 50),
  description text not null check (char_length(description) between 1 and 200),
  amount numeric(18, 4) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (order_id, line_no),
  foreign key (organization_id, order_id) references public.production_orders (organization_id, id) on delete cascade
);
create index production_order_costs_order_idx on public.production_order_costs (order_id, line_no);
create trigger production_order_costs_audit_columns before insert or update on public.production_order_costs
  for each row execute function public.tg_set_audit_columns();
create trigger production_order_costs_lock_org before update on public.production_order_costs
  for each row execute function public.tg_lock_organization_id();

-- ---------------------------------------------------------------- immutability guards
create or replace function public.tg_production_orders_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Only draft production orders can be deleted' using errcode = '42501';
    end if;
    return old;
  end if;
  if old.status <> 'draft' and current_setting('erp.posting', true) is distinct from 'on' then
    raise exception 'Completed production orders cannot be edited; reverse the order instead' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger production_orders_guard before update or delete on public.production_orders
  for each row execute function public.tg_production_orders_guard();

create or replace function public.tg_production_children_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status public.production_status;
begin
  select status into v_status from public.production_orders where id = coalesce(new.order_id, old.order_id);
  if v_status is not null and v_status <> 'draft' and current_setting('erp.posting', true) is distinct from 'on' then
    raise exception 'Completed production orders cannot be edited; reverse the order instead' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger production_order_lines_guard before insert or update or delete on public.production_order_lines
  for each row execute function public.tg_production_children_guard();
create trigger production_order_costs_guard before insert or update or delete on public.production_order_costs
  for each row execute function public.tg_production_children_guard();

-- ---------------------------------------------------------------- RLS (read-only for clients)
alter table public.recipes enable row level security;
alter table public.recipe_lines enable row level security;
alter table public.production_orders enable row level security;
alter table public.production_order_lines enable row level security;
alter table public.production_order_costs enable row level security;
create policy recipes_select on public.recipes for select to authenticated
  using (organization_id = any ((select public.member_org_ids('viewer'::public.org_role))::uuid[]));
create policy recipe_lines_select on public.recipe_lines for select to authenticated
  using (organization_id = any ((select public.member_org_ids('viewer'::public.org_role))::uuid[]));
create policy production_orders_select on public.production_orders for select to authenticated
  using (organization_id = any ((select public.member_org_ids('viewer'::public.org_role))::uuid[]));
create policy production_order_lines_select on public.production_order_lines for select to authenticated
  using (organization_id = any ((select public.member_org_ids('viewer'::public.org_role))::uuid[]));
-- Extra costs are cost data: only roles that may see cost.
create policy production_order_costs_select on public.production_order_costs for select to authenticated
  using (organization_id = any ((select public.role_org_ids('{accountant,inventory}'::public.org_role[]))::uuid[]));
revoke insert, update, delete, truncate on public.recipes, public.recipe_lines, public.production_orders,
  public.production_order_lines, public.production_order_costs from anon, authenticated;
revoke all on public.recipes, public.recipe_lines, public.production_orders,
  public.production_order_lines, public.production_order_costs from anon;

-- ---------------------------------------------------------------- calculation helpers
-- Material needed for an order. Mirrors scaleRecipeQty() in packages/shared/src/manufacturing.ts
-- (parity tested on both sides): recipe qty × (order output ÷ recipe output) × (1 + wastage%).
create or replace function public.recipe_scaled_qty(
  p_line_qty numeric, p_recipe_output_base numeric, p_order_output_base numeric, p_wastage_pct numeric
)
returns numeric
language sql
immutable
parallel safe
set search_path = ''
as $$
  select round(p_line_qty * p_order_output_base / p_recipe_output_base * (1 + coalesce(p_wastage_pct, 0) / 100), 6);
$$;
revoke all on function public.recipe_scaled_qty(numeric, numeric, numeric, numeric) from public, anon;
grant execute on function public.recipe_scaled_qty(numeric, numeric, numeric, numeric) to authenticated;

-- Internal: unit factor of a product's unit (raises when the unit is not set up).
create or replace function public.product_unit_factor(p_product_id uuid, p_unit_id uuid)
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
  return v_factor;
end;
$$;
revoke all on function public.product_unit_factor(uuid, uuid) from public, anon, authenticated;

-- Internal: the product must be an active, stock-tracked product of the organization.
create or replace function public.assert_stock_product(p_org_id uuid, p_product_id uuid, p_what text)
returns public.products
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.products;
begin
  select * into v from public.products where id = p_product_id and organization_id = p_org_id;
  if not found then raise exception '% not found', p_what using errcode = 'P0002'; end if;
  if not v.track_inventory then
    raise exception '% "%" does not track stock, so it cannot be used in manufacturing', p_what, v.name using errcode = '22023';
  end if;
  if v.archived_at is not null then
    raise exception '% "%" is archived', p_what, v.name using errcode = '22023';
  end if;
  return v;
end;
$$;
revoke all on function public.assert_stock_product(uuid, uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- recipe RPCs
-- p: { organizationId, id?, productId, outputQty, outputUnitId, notes?, lines: [{ productId, unitId, qty, wastagePct?, notes? }] }
-- No id (or a recipe already used in production) → a new version that becomes the active one.
create or replace function public.save_recipe(p jsonb)
returns public.recipes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'organizationId')::uuid;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_product uuid := (p ->> 'productId')::uuid;
  v_old public.recipes;
  v_rec public.recipes;
  v_prod public.products;
  v_factor numeric;
  v_qty numeric := (p ->> 'outputQty')::numeric;
  v_unit uuid := (p ->> 'outputUnitId')::uuid;
  v_line record;
  v_n int := 0;
  v_comp public.products;
  v_cfactor numeric;
  v_cycle text;
  v_used boolean := false;
  v_version int;
begin
  perform public.assert_stock_role(v_org);
  v_prod := public.assert_stock_product(v_org, v_product, 'Product');
  if v_qty is null or v_qty <= 0 then raise exception 'Enter how much one batch makes' using errcode = '22023'; end if;
  v_factor := public.product_unit_factor(v_product, v_unit);
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then
    raise exception 'Add at least one material' using errcode = '22023';
  end if;
  if jsonb_array_length(p -> 'lines') > 200 then raise exception 'At most 200 materials' using errcode = '22023'; end if;

  if v_id is not null then
    select * into v_old from public.recipes where id = v_id and organization_id = v_org for update;
    if not found then raise exception 'Recipe not found' using errcode = 'P0002'; end if;
    if v_old.product_id <> v_product then
      raise exception 'A recipe cannot be moved to another product; create a new recipe instead' using errcode = '22023';
    end if;
    v_used := exists (select 1 from public.production_orders where recipe_id = v_old.id and status <> 'draft');
  end if;

  -- materials: tracked, not the product itself, no duplicates, no loops
  for v_line in select value as l, ordinality as n from jsonb_array_elements(p -> 'lines') with ordinality loop
    v_comp := public.assert_stock_product(v_org, (v_line.l ->> 'productId')::uuid, format('Material %s', v_line.n));
    if v_comp.id = v_product then
      raise exception 'Material %: a product cannot be made from itself', v_line.n using errcode = '22023';
    end if;
  end loop;
  if (select count(distinct x ->> 'productId') from jsonb_array_elements(p -> 'lines') x) <> jsonb_array_length(p -> 'lines') then
    raise exception 'Each material can appear only once; combine the quantities' using errcode = '22023';
  end if;
  with recursive tree(product_id, path) as (
    select (x ->> 'productId')::uuid, array[v_product, (x ->> 'productId')::uuid]
    from jsonb_array_elements(p -> 'lines') x
    union all
    select rl.product_id, t.path || rl.product_id
    from tree t
    join public.recipes r on r.product_id = t.product_id and r.organization_id = v_org and r.is_active
    join public.recipe_lines rl on rl.recipe_id = r.id
    where not rl.product_id = any (t.path[2:]) and array_length(t.path, 1) < 30
  )
  select (select pr.name from public.products pr where pr.id = t.path[2]) into v_cycle
  from tree t where t.product_id = v_product limit 1;
  if v_cycle is not null then
    raise exception '"%" is itself made using "%", so it cannot be a material here', v_cycle, v_prod.name using errcode = '22023';
  end if;

  if v_id is not null and not v_used then
    update public.recipes set output_qty = v_qty, output_unit_id = v_unit, output_factor = v_factor,
      output_qty_base = round(v_qty * v_factor, 6), notes = nullif(trim(p ->> 'notes'), ''), is_active = true
    where id = v_old.id returning * into v_rec;
    delete from public.recipe_lines where recipe_id = v_rec.id;
    -- re-activating an inactive version replaces whichever is active now
    update public.recipes set is_active = false
    where organization_id = v_org and product_id = v_product and is_active and id <> v_rec.id;
  else
    update public.recipes set is_active = false where organization_id = v_org and product_id = v_product and is_active;
    select coalesce(max(version), 0) + 1 into v_version from public.recipes where organization_id = v_org and product_id = v_product;
    insert into public.recipes (organization_id, product_id, version, output_qty, output_unit_id, output_factor, output_qty_base, notes)
    values (v_org, v_product, v_version, v_qty, v_unit, v_factor, round(v_qty * v_factor, 6), nullif(trim(p ->> 'notes'), ''))
    returning * into v_rec;
  end if;

  for v_line in select value as l from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    if coalesce((v_line.l ->> 'qty')::numeric, 0) <= 0 then
      raise exception 'Material %: enter a quantity', v_n using errcode = '22023';
    end if;
    v_cfactor := public.product_unit_factor((v_line.l ->> 'productId')::uuid, (v_line.l ->> 'unitId')::uuid);
    insert into public.recipe_lines (organization_id, recipe_id, line_no, product_id, unit_id, qty, unit_factor, qty_base, wastage_pct, notes)
    values (v_org, v_rec.id, v_n, (v_line.l ->> 'productId')::uuid, (v_line.l ->> 'unitId')::uuid,
      (v_line.l ->> 'qty')::numeric, v_cfactor, round((v_line.l ->> 'qty')::numeric * v_cfactor, 6),
      coalesce(nullif(v_line.l ->> 'wastagePct', '')::numeric, 0), nullif(trim(v_line.l ->> 'notes'), ''));
  end loop;
  return v_rec;
end;
$$;

-- Deactivate (the product can then no longer be produced until a recipe is active again).
create or replace function public.set_recipe_active(p_recipe_id uuid, p_active boolean)
returns public.recipes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.recipes;
begin
  select * into v from public.recipes where id = p_recipe_id for update;
  if not found then raise exception 'Recipe not found' using errcode = 'P0002'; end if;
  perform public.assert_stock_role(v.organization_id);
  if p_active then
    update public.recipes set is_active = false
    where organization_id = v.organization_id and product_id = v.product_id and is_active and id <> v.id;
  end if;
  update public.recipes set is_active = p_active where id = v.id returning * into v;
  return v;
end;
$$;

-- ---------------------------------------------------------------- production RPCs
-- p: { organizationId, id?, recipeId, warehouseId, docDate, outputQty, outputUnitId, notes?,
--      lines?: [{ productId, unitId, qty }], costs?: [{ description, amount }] }
-- Without lines the materials are taken from the recipe (scaled, with wastage).
create or replace function public.save_production_order(p jsonb)
returns public.production_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'organizationId')::uuid;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_recipe public.recipes;
  v_ord public.production_orders;
  v_qty numeric := (p ->> 'outputQty')::numeric;
  v_unit uuid := coalesce(nullif(p ->> 'outputUnitId', '')::uuid, null);
  v_factor numeric;
  v_base numeric;
  v_line record;
  v_n int := 0;
  v_cfactor numeric;
  v_planned numeric;
  v_extra numeric := 0;
begin
  perform public.assert_stock_role(v_org);
  select * into v_recipe from public.recipes where id = (p ->> 'recipeId')::uuid and organization_id = v_org;
  if not found then raise exception 'Recipe not found' using errcode = 'P0002'; end if;
  perform public.assert_stock_product(v_org, v_recipe.product_id, 'Product');
  if v_qty is null or v_qty <= 0 then raise exception 'Enter how much to make' using errcode = '22023'; end if;
  v_unit := coalesce(v_unit, v_recipe.output_unit_id);
  v_factor := public.product_unit_factor(v_recipe.product_id, v_unit);
  v_base := round(v_qty * v_factor, 6);
  if not exists (select 1 from public.warehouses where id = (p ->> 'warehouseId')::uuid and organization_id = v_org and archived_at is null) then
    raise exception 'Choose a warehouse' using errcode = '22023';
  end if;
  if nullif(p ->> 'docDate', '') is null then raise exception 'Enter the date' using errcode = '22023'; end if;

  if v_id is null then
    if not v_recipe.is_active then
      raise exception 'This recipe version is no longer active; use the current recipe' using errcode = '22023';
    end if;
    insert into public.production_orders (organization_id, recipe_id, product_id, warehouse_id, doc_date, output_qty,
      output_unit_id, unit_factor, qty_base, notes)
    values (v_org, v_recipe.id, v_recipe.product_id, (p ->> 'warehouseId')::uuid, (p ->> 'docDate')::date, v_qty,
      v_unit, v_factor, v_base, nullif(trim(p ->> 'notes'), ''))
    returning * into v_ord;
  else
    select * into v_ord from public.production_orders where id = v_id and organization_id = v_org for update;
    if not found then raise exception 'Production order not found' using errcode = 'P0002'; end if;
    if v_ord.status <> 'draft' then
      raise exception 'Completed production orders cannot be edited; reverse the order instead' using errcode = '22023';
    end if;
    update public.production_orders set recipe_id = v_recipe.id, product_id = v_recipe.product_id,
      warehouse_id = (p ->> 'warehouseId')::uuid, doc_date = (p ->> 'docDate')::date, output_qty = v_qty,
      output_unit_id = v_unit, unit_factor = v_factor, qty_base = v_base, notes = nullif(trim(p ->> 'notes'), '')
    where id = v_ord.id returning * into v_ord;
    delete from public.production_order_lines where order_id = v_ord.id;
    delete from public.production_order_costs where order_id = v_ord.id;
  end if;

  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then
    insert into public.production_order_lines (organization_id, order_id, line_no, product_id, unit_id, unit_factor, planned_qty, qty, qty_base)
    select v_org, v_ord.id, rl.line_no, rl.product_id, rl.unit_id, rl.unit_factor,
      public.recipe_scaled_qty(rl.qty, v_recipe.output_qty_base, v_base, rl.wastage_pct),
      public.recipe_scaled_qty(rl.qty, v_recipe.output_qty_base, v_base, rl.wastage_pct),
      round(public.recipe_scaled_qty(rl.qty, v_recipe.output_qty_base, v_base, rl.wastage_pct) * rl.unit_factor, 6)
    from public.recipe_lines rl where rl.recipe_id = v_recipe.id;
  else
    if jsonb_array_length(p -> 'lines') > 200 then raise exception 'At most 200 materials' using errcode = '22023'; end if;
    if (select count(distinct x ->> 'productId') from jsonb_array_elements(p -> 'lines') x) <> jsonb_array_length(p -> 'lines') then
      raise exception 'Each material can appear only once; combine the quantities' using errcode = '22023';
    end if;
    for v_line in select value as l from jsonb_array_elements(p -> 'lines') loop
      v_n := v_n + 1;
      perform public.assert_stock_product(v_org, (v_line.l ->> 'productId')::uuid, format('Material %s', v_n));
      if (v_line.l ->> 'productId')::uuid = v_recipe.product_id then
        raise exception 'Material %: a product cannot be made from itself', v_n using errcode = '22023';
      end if;
      if coalesce((v_line.l ->> 'qty')::numeric, -1) < 0 then
        raise exception 'Material %: enter a quantity', v_n using errcode = '22023';
      end if;
      v_cfactor := public.product_unit_factor((v_line.l ->> 'productId')::uuid, (v_line.l ->> 'unitId')::uuid);
      -- planned quantity, expressed in this line's unit, when the material is in the recipe
      select round(public.recipe_scaled_qty(rl.qty_base, v_recipe.output_qty_base, v_base, rl.wastage_pct) / v_cfactor, 6)
      into v_planned
      from public.recipe_lines rl where rl.recipe_id = v_recipe.id and rl.product_id = (v_line.l ->> 'productId')::uuid;
      insert into public.production_order_lines (organization_id, order_id, line_no, product_id, unit_id, unit_factor, planned_qty, qty, qty_base)
      values (v_org, v_ord.id, v_n, (v_line.l ->> 'productId')::uuid, (v_line.l ->> 'unitId')::uuid, v_cfactor, v_planned,
        (v_line.l ->> 'qty')::numeric, round((v_line.l ->> 'qty')::numeric * v_cfactor, 6));
    end loop;
  end if;

  v_n := 0;
  if jsonb_array_length(coalesce(p -> 'costs', '[]')) > 50 then raise exception 'At most 50 extra costs' using errcode = '22023'; end if;
  for v_line in select value as l from jsonb_array_elements(coalesce(p -> 'costs', '[]')) loop
    continue when nullif(trim(v_line.l ->> 'description'), '') is null and coalesce(nullif(v_line.l ->> 'amount', '')::numeric, 0) = 0;
    v_n := v_n + 1;
    if nullif(trim(v_line.l ->> 'description'), '') is null then
      raise exception 'Extra cost %: describe the cost', v_n using errcode = '22023';
    end if;
    if coalesce(nullif(v_line.l ->> 'amount', '')::numeric, -1) < 0 then
      raise exception 'Extra cost %: enter an amount', v_n using errcode = '22023';
    end if;
    insert into public.production_order_costs (organization_id, order_id, line_no, description, amount)
    values (v_org, v_ord.id, v_n, trim(v_line.l ->> 'description'), round((v_line.l ->> 'amount')::numeric, 4));
    v_extra := v_extra + round((v_line.l ->> 'amount')::numeric, 4);
  end loop;
  update public.production_orders set extra_cost = v_extra where id = v_ord.id returning * into v_ord;
  return v_ord;
end;
$$;

-- Complete: consume materials, receive the finished product at cost, number the order.
create or replace function public.complete_production(p_order_id uuid)
returns public.production_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ord public.production_orders;
  v_line record;
  v_mv public.stock_movements;
  v_number text;
  v_material numeric := 0;
  v_total numeric;
  v_cost numeric;
begin
  select * into v_ord from public.production_orders where id = p_order_id for update;
  if not found then raise exception 'Production order not found' using errcode = 'P0002'; end if;
  perform public.assert_stock_role(v_ord.organization_id);
  if v_ord.status <> 'draft' then raise exception 'This production order is already %', v_ord.status using errcode = '22023'; end if;
  perform public.assert_stock_product(v_ord.organization_id, v_ord.product_id, 'Product');
  if not exists (select 1 from public.production_order_lines where order_id = v_ord.id and qty_base > 0) then
    raise exception 'Enter at least one material quantity' using errcode = '22023';
  end if;

  perform set_config('erp.posting', 'on', true);
  v_number := public.next_document_number(v_ord.organization_id, 'PRD', v_ord.doc_date);

  -- 1) materials out, valued at the current weighted average
  for v_line in
    select * from public.production_order_lines where order_id = v_ord.id and qty_base > 0 order by line_no
  loop
    insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty, movement_date,
      reason, reference_type, reference_id)
    values (v_ord.organization_id, v_line.product_id, v_ord.warehouse_id, 'production_out', -v_line.qty_base,
      v_ord.doc_date, v_number, 'production', v_ord.id)
    returning * into v_mv;
    v_cost := round(v_line.qty_base * v_mv.unit_cost, 4);
    update public.production_order_lines set unit_cost = v_mv.unit_cost, cost = v_cost where id = v_line.id;
    v_material := v_material + v_cost;
  end loop;

  -- 2) finished product in at materials + extra costs
  v_total := v_material + v_ord.extra_cost;
  insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty, unit_cost,
    movement_date, reason, reference_type, reference_id)
  values (v_ord.organization_id, v_ord.product_id, v_ord.warehouse_id, 'production_in', v_ord.qty_base,
    round(v_total / v_ord.qty_base, 6), v_ord.doc_date, v_number, 'production', v_ord.id);

  update public.production_orders set status = 'completed', number = v_number, material_cost = v_material,
    total_cost = v_total, unit_cost = round(v_total / v_ord.qty_base, 6), completed_at = now(), completed_by = auth.uid()
  where id = v_ord.id returning * into v_ord;
  perform set_config('erp.posting', 'off', true);
  return v_ord;
end;
$$;

-- Reverse: take the finished product back out and put the materials back, at the
-- costs of the original order, dated today (or the order date if later).
create or replace function public.reverse_production(p_order_id uuid, p_reason text)
returns public.production_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ord public.production_orders;
  v_date date;
  v_line record;
  v_reason text;
begin
  select * into v_ord from public.production_orders where id = p_order_id for update;
  if not found then raise exception 'Production order not found' using errcode = 'P0002'; end if;
  perform public.assert_stock_role(v_ord.organization_id);
  if nullif(trim(p_reason), '') is null then raise exception 'Enter a reason' using errcode = '22023'; end if;
  if v_ord.status = 'draft' then raise exception 'Delete the draft instead' using errcode = '22023'; end if;
  if v_ord.status = 'reversed' then raise exception 'This production order is already reversed' using errcode = '22023'; end if;

  v_date := greatest(public.org_today(v_ord.organization_id), v_ord.doc_date);
  v_reason := 'Reversal of ' || v_ord.number;
  perform set_config('erp.posting', 'on', true);

  insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty, unit_cost,
    movement_date, reason, reference_type, reference_id)
  values (v_ord.organization_id, v_ord.product_id, v_ord.warehouse_id, 'production_out', -v_ord.qty_base,
    v_ord.unit_cost, v_date, v_reason, 'production', v_ord.id);

  for v_line in
    select * from public.production_order_lines where order_id = v_ord.id and qty_base > 0 order by line_no
  loop
    insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty, unit_cost,
      movement_date, reason, reference_type, reference_id)
    values (v_ord.organization_id, v_line.product_id, v_ord.warehouse_id, 'production_in', v_line.qty_base,
      v_line.unit_cost, v_date, v_reason, 'production', v_ord.id);
  end loop;

  update public.production_orders set status = 'reversed', reversed_at = now(), reversed_by = auth.uid(),
    reverse_date = v_date, reverse_reason = trim(p_reason)
  where id = v_ord.id returning * into v_ord;
  perform set_config('erp.posting', 'off', true);
  return v_ord;
end;
$$;

create or replace function public.delete_production_draft(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.production_orders;
begin
  select * into v from public.production_orders where id = p_order_id for update;
  if not found then raise exception 'Production order not found' using errcode = 'P0002'; end if;
  perform public.assert_stock_role(v.organization_id);
  if v.status <> 'draft' then raise exception 'Only drafts can be deleted; reverse the order instead' using errcode = '22023'; end if;
  delete from public.production_orders where id = v.id;
end;
$$;

-- ---------------------------------------------------------------- list views
create view public.recipe_list
with (security_invoker = true) as
select r.id, r.organization_id, r.product_id, p.sku::text as sku, p.name as product_name, r.version,
  r.output_qty, u.code::text as unit_code, r.output_qty_base, bu.code::text as base_unit_code,
  r.is_active, r.notes, r.created_at, r.updated_at,
  (select count(*) from public.recipe_lines rl where rl.recipe_id = r.id)::int as material_count,
  (select string_agg(cp.name, ', ' order by rl.line_no) from public.recipe_lines rl
   join public.products cp on cp.id = rl.product_id where rl.recipe_id = r.id) as materials,
  (select count(*) from public.production_orders po where po.recipe_id = r.id and po.status = 'completed')::int as times_used
from public.recipes r
join public.products p on p.id = r.product_id
join public.units u on u.id = r.output_unit_id
join public.units bu on bu.id = p.base_unit_id;

create view public.production_order_list
with (security_invoker = true) as
select po.id, po.organization_id, po.number, po.status, po.doc_date, po.product_id, p.sku::text as sku,
  p.name as product_name, po.recipe_id, r.version as recipe_version, po.output_qty, u.code::text as unit_code,
  po.qty_base, po.warehouse_id, w.name as warehouse_name, po.extra_cost, po.material_cost, po.total_cost,
  po.unit_cost, po.notes, po.created_at, po.completed_at, po.reversed_at,
  (select string_agg(cp.name, ', ' order by l.line_no) from public.production_order_lines l
   join public.products cp on cp.id = l.product_id where l.order_id = po.id and l.qty > 0) as materials
from public.production_orders po
join public.products p on p.id = po.product_id
join public.recipes r on r.id = po.recipe_id
join public.units u on u.id = po.output_unit_id
join public.warehouses w on w.id = po.warehouse_id;

revoke all on public.recipe_list, public.production_order_list from anon;
grant select on public.recipe_list, public.production_order_list to authenticated;

-- Where a material is used: active and past recipes, and how much was consumed.
create or replace function public.product_where_used(p_product_id uuid)
returns table (
  recipe_id uuid, product_id uuid, sku text, product_name text, version integer, is_active boolean,
  qty numeric, unit_code text, output_qty numeric, output_unit_code text, consumed_base numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org uuid := (select organization_id from public.products where id = p_product_id);
begin
  perform public.report_assert_member(v_org);
  return query
  select r.id, p.id, p.sku::text, p.name, r.version, r.is_active, rl.qty, cu.code::text, r.output_qty, ou.code::text,
    coalesce((select sum(l.qty_base) from public.production_order_lines l
              join public.production_orders po on po.id = l.order_id
              where l.product_id = p_product_id and po.recipe_id = r.id and po.status = 'completed'), 0)
  from public.recipe_lines rl
  join public.recipes r on r.id = rl.recipe_id
  join public.products p on p.id = r.product_id
  join public.units cu on cu.id = rl.unit_id
  join public.units ou on ou.id = r.output_unit_id
  where rl.product_id = p_product_id and rl.organization_id = v_org
  order by r.is_active desc, p.name, r.version desc;
end;
$$;

-- ---------------------------------------------------------------- reports
-- Production per finished product for a period (completed orders; reversed ones excluded).
create or replace function public.report_production(p_org_id uuid, p_from date, p_to date)
returns table (
  product_id uuid, sku text, name text, unit text, orders bigint, qty numeric, material_cost numeric,
  extra_cost numeric, total_cost numeric, avg_unit_cost numeric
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
  select pr.id, pr.sku::text, pr.name, u.code::text, count(*), round(sum(po.qty_base), 6),
    case when v_cost then round(sum(po.material_cost), 2) end,
    case when v_cost then round(sum(po.extra_cost), 2) end,
    case when v_cost then round(sum(po.total_cost), 2) end,
    case when v_cost then round(sum(po.total_cost) / nullif(sum(po.qty_base), 0), 4) end
  from public.production_orders po
  join public.products pr on pr.id = po.product_id
  join public.units u on u.id = pr.base_unit_id
  where po.organization_id = p_org_id and po.status = 'completed'
    and (p_from is null or po.doc_date >= p_from) and (p_to is null or po.doc_date <= p_to)
  group by pr.id, pr.sku, pr.name, u.code
  order by pr.name;
end;
$$;

-- Materials consumed by production for a period, with the products they went into.
create or replace function public.report_materials_consumed(p_org_id uuid, p_from date, p_to date)
returns table (
  product_id uuid, sku text, name text, unit text, qty numeric, cost numeric, used_in text, orders bigint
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
  select pr.id, pr.sku::text, pr.name, u.code::text, round(sum(l.qty_base), 6),
    case when v_cost then round(sum(l.cost), 2) end,
    string_agg(distinct fp.name, ', '),
    count(distinct po.id)
  from public.production_order_lines l
  join public.production_orders po on po.id = l.order_id
  join public.products pr on pr.id = l.product_id
  join public.products fp on fp.id = po.product_id
  join public.units u on u.id = pr.base_unit_id
  where po.organization_id = p_org_id and po.status = 'completed' and l.qty_base > 0
    and (p_from is null or po.doc_date >= p_from) and (p_to is null or po.doc_date <= p_to)
  group by pr.id, pr.sku, pr.name, u.code
  order by pr.name;
end;
$$;

-- Consumption in production counts as movement for "slow moving".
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
                     where m.product_id = pr.id and m.movement_type in ('sale', 'production_out')) ls on true
  left join lateral (select min(m.movement_date) as d from public.stock_movements m where m.product_id = pr.id) fs on true
  where pc.organization_id = p_org_id and pc.qty_on_hand > 0 and pr.archived_at is null
    and v_today - coalesce(ls.d, fs.d) >= greatest(p_days, 0)
  order by 8 desc, pr.name;
end;
$$;

-- ---------------------------------------------------------------- grants
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.save_recipe(jsonb)',
    'public.set_recipe_active(uuid, boolean)',
    'public.save_production_order(jsonb)',
    'public.complete_production(uuid)',
    'public.reverse_production(uuid, text)',
    'public.delete_production_draft(uuid)',
    'public.product_where_used(uuid)',
    'public.report_production(uuid, date, date)',
    'public.report_materials_consumed(uuid, date, date)',
    'public.report_slow_moving(uuid, integer)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
