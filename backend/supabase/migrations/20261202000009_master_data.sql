-- =============================================================================
-- 0009 · Master data: units, categories, brands, HS codes, warehouses,
--        products (+ packaging units), parties (customers & suppliers)
-- =============================================================================
-- Tenant-safety pattern used from here on:
--   * every table has organization_id and UNIQUE (organization_id, id)
--   * children reference parents with COMPOSITE foreign keys
--     (organization_id, parent_id) → parent (organization_id, id), so a row can
--     never point at another tenant's data, whatever the application does
--   * organization_id is immutable after insert (tg_lock_organization_id)
--   * RLS on every table; writes limited by role via has_org_role()
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------- enums
create type public.unit_dimension as enum ('count', 'mass', 'volume', 'length', 'area');
-- MUST match TAX_CATEGORIES in packages/shared/src/constants.ts
create type public.tax_category as enum ('standard', 'reduced', 'exempt', 'zero_rated', 'fixed_per_unit');
create type public.party_tax_status as enum ('registered', 'unregistered');
create type public.balance_direction as enum ('receivable', 'payable');

-- ---------------------------------------------------------------- org setting
alter table public.organizations
  add column allow_negative_stock boolean not null default false;
grant update (allow_negative_stock) on public.organizations to authenticated;

-- ---------------------------------------------------------------- generic guard
-- Moving a row to another organization is never allowed (prevents a user who
-- belongs to two orgs from re-homing data via UPDATE).
create or replace function public.tg_lock_organization_id()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'organization_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Helper to attach the standard triggers to a tenant table.
create or replace function public.attach_tenant_triggers(p_table regclass, p_redact text[] default '{}')
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_name text := (select relname from pg_class where oid = p_table);
begin
  execute format(
    'create trigger %I before insert or update on %s for each row execute function public.tg_set_audit_columns()',
    v_name || '_audit_columns', p_table);
  execute format(
    'create trigger %I before update on %s for each row execute function public.tg_lock_organization_id()',
    v_name || '_lock_org', p_table);
  execute format(
    'create trigger %I after insert or update or delete on %s for each row execute function public.tg_audit(%s)',
    v_name || '_audit', p_table,
    coalesce((select string_agg(quote_literal(r), ', ') from unnest(p_redact) r), ''));
end;
$$;
revoke all on function public.attach_tenant_triggers(regclass, text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------- units
create table public.units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code extensions.citext not null check (code ~ '^[A-Za-z0-9.\-_/³²]{1,12}$'),
  name text not null check (char_length(name) between 1 and 60),
  dimension public.unit_dimension not null,
  -- Size of this unit in the dimension's reference unit (kg, L, pcs, m, m²).
  factor numeric(24, 12) not null check (factor > 0),
  is_system boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, code)
);
select public.attach_tenant_triggers('public.units');

-- ---------------------------------------------------------------- categories (tree)
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  parent_id uuid,
  name extensions.citext not null check (char_length(name) between 1 and 80),
  code extensions.citext check (char_length(code) <= 20),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  foreign key (organization_id, parent_id) references public.categories (organization_id, id) on delete restrict,
  check (parent_id is distinct from id)
);
create unique index categories_name_per_parent
  on public.categories (organization_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), name);
select public.attach_tenant_triggers('public.categories');

-- ---------------------------------------------------------------- brands
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name extensions.citext not null check (char_length(name) between 1 and 80),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, name)
);
select public.attach_tenant_triggers('public.brands');

-- ---------------------------------------------------------------- HS codes
create table public.hs_codes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- e.g. 2902.3000 or 27101941 — digits with optional dots
  code text not null check (code ~ '^[0-9]{4}(\.?[0-9]{2}){0,3}$'),
  description text not null check (char_length(description) between 1 and 300),
  default_tax_rate numeric(9, 4) check (default_tax_rate between 0 and 100),
  default_tax_category public.tax_category not null default 'standard',
  -- Unit of measure label required by FBR digital invoicing (e.g. "KG", "Liter").
  uom_code text check (char_length(uom_code) <= 40),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, code)
);
select public.attach_tenant_triggers('public.hs_codes');

-- ---------------------------------------------------------------- warehouses
create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code extensions.citext not null check (code ~ '^[A-Za-z0-9\-_]{1,20}$'),
  name text not null check (char_length(name) between 1 and 80),
  address text check (char_length(address) <= 300),
  is_default boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, code)
);
create unique index warehouses_one_default on public.warehouses (organization_id) where is_default;
select public.attach_tenant_triggers('public.warehouses');

-- ---------------------------------------------------------------- products
create table public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  sku extensions.citext not null check (sku ~ '^[A-Za-z0-9.\-_/]{1,40}$'),
  barcode text check (barcode ~ '^[A-Za-z0-9\-]{4,40}$'),
  name text not null check (char_length(name) between 1 and 200),
  description text check (char_length(description) <= 2000),
  category_id uuid,
  brand_id uuid,
  hs_code_id uuid,
  base_unit_id uuid not null,
  tax_category public.tax_category not null default 'standard',
  -- Prices are PER BASE UNIT (e.g. per L). Packaging prices derive from factors
  -- unless product_units overrides them.
  sale_rate numeric(18, 4) not null default 0 check (sale_rate >= 0),
  purchase_rate numeric(18, 4) not null default 0 check (purchase_rate >= 0),
  retail_price numeric(18, 4) check (retail_price >= 0),
  reorder_level numeric(18, 6) not null default 0 check (reorder_level >= 0),
  track_inventory boolean not null default true,
  image_path text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, sku),
  foreign key (organization_id, category_id) references public.categories (organization_id, id) on delete restrict,
  foreign key (organization_id, brand_id) references public.brands (organization_id, id) on delete restrict,
  foreign key (organization_id, hs_code_id) references public.hs_codes (organization_id, id) on delete restrict,
  foreign key (organization_id, base_unit_id) references public.units (organization_id, id) on delete restrict
);
create unique index products_barcode_per_org on public.products (organization_id, barcode) where barcode is not null;
create index products_org_active_idx on public.products (organization_id) where archived_at is null;
create index products_category_idx on public.products (organization_id, category_id);
create index products_hs_idx on public.products (organization_id, hs_code_id);
create index products_name_trgm on public.products using gin (name extensions.gin_trgm_ops);
select public.attach_tenant_triggers('public.products');

-- ---------------------------------------------------------------- product_units (packaging)
create table public.product_units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  product_id uuid not null,
  unit_id uuid not null,
  -- How many BASE units one of this unit holds (drum → 200 when base is L).
  factor numeric(24, 12) not null check (factor > 0),
  is_base boolean not null default false,
  is_default_sale boolean not null default false,
  is_default_purchase boolean not null default false,
  barcode text check (barcode ~ '^[A-Za-z0-9\-]{4,40}$'),
  weight_kg numeric(18, 6) check (weight_kg >= 0),
  volume_l numeric(18, 6) check (volume_l >= 0),
  sale_rate numeric(18, 4) check (sale_rate >= 0),
  purchase_rate numeric(18, 4) check (purchase_rate >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (product_id, unit_id),
  foreign key (organization_id, product_id) references public.products (organization_id, id) on delete cascade,
  foreign key (organization_id, unit_id) references public.units (organization_id, id) on delete restrict,
  check (not is_base or factor = 1)
);
create unique index product_units_one_base on public.product_units (product_id) where is_base;
create unique index product_units_one_default_sale on public.product_units (product_id) where is_default_sale;
create unique index product_units_one_default_purchase on public.product_units (product_id) where is_default_purchase;
select public.attach_tenant_triggers('public.product_units');

-- Keep the base packaging row in sync with products.base_unit_id.
create or replace function public.tg_products_sync_base_unit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.product_units (organization_id, product_id, unit_id, factor, is_base, is_default_sale, is_default_purchase)
    values (new.organization_id, new.id, new.base_unit_id, 1, true, true, true);
  elsif new.base_unit_id is distinct from old.base_unit_id then
    if exists (select 1 from public.stock_movements where product_id = new.id) then
      raise exception 'The base unit cannot change after stock has been recorded' using errcode = '22023';
    end if;
    delete from public.product_units where product_id = new.id and unit_id = new.base_unit_id and not is_base;
    update public.product_units set unit_id = new.base_unit_id where product_id = new.id and is_base;
  end if;
  return null;
end;
$$;
revoke all on function public.tg_products_sync_base_unit() from public, anon, authenticated;

-- The base row is managed by the trigger above. Clients can edit packaging rows
-- freely, but the base row must always mirror products.base_unit_id with factor 1.
create or replace function public.tg_product_units_protect_base()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_base uuid;
begin
  if tg_op = 'DELETE' then
    if old.is_base and exists (select 1 from public.products p where p.id = old.product_id) then
      raise exception 'The base unit row cannot be deleted' using errcode = '22023';
    end if;
    return old;
  end if;

  select base_unit_id into v_base from public.products where id = new.product_id;
  if tg_op = 'UPDATE' and new.is_base is distinct from old.is_base then
    raise exception 'The base flag cannot be changed; change the product base unit instead' using errcode = '22023';
  end if;
  if new.is_base and new.unit_id is distinct from v_base then
    raise exception 'The base row must use the product base unit' using errcode = '22023';
  end if;
  if not new.is_base and new.unit_id = v_base then
    raise exception 'This unit is already the product base unit' using errcode = '23505';
  end if;
  return new;
end;
$$;

create trigger product_units_protect_base
  before insert or update or delete on public.product_units
  for each row execute function public.tg_product_units_protect_base();

-- ---------------------------------------------------------------- parties
create table public.parties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code extensions.citext check (code ~ '^[A-Za-z0-9\-_]{1,20}$'),
  name text not null check (char_length(name) between 1 and 200),
  legal_name text check (char_length(legal_name) <= 200),
  is_customer boolean not null default false,
  is_supplier boolean not null default false,
  tax_status public.party_tax_status not null default 'unregistered',
  ntn text check (ntn ~ '^[A-Za-z0-9-]{3,30}$'),
  cnic text check (cnic ~ '^[0-9]{5}-?[0-9]{7}-?[0-9]$'),
  strn text check (strn ~ '^[A-Za-z0-9-]{3,30}$'),
  contact_person text check (char_length(contact_person) <= 120),
  phone text check (char_length(phone) <= 40),
  email extensions.citext check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address jsonb not null default '{}'::jsonb check (jsonb_typeof(address) = 'object'),
  credit_limit numeric(18, 4) check (credit_limit >= 0),
  opening_balance numeric(18, 4) not null default 0 check (opening_balance >= 0),
  opening_balance_direction public.balance_direction not null default 'receivable',
  opening_balance_date date,
  notes text check (char_length(notes) <= 2000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  check (is_customer or is_supplier),
  -- Registered parties need a tax number for sales-tax invoices.
  check (tax_status = 'unregistered' or ntn is not null or strn is not null)
);
create unique index parties_code_per_org on public.parties (organization_id, code) where code is not null;
create index parties_customers_idx on public.parties (organization_id) where is_customer and archived_at is null;
create index parties_suppliers_idx on public.parties (organization_id) where is_supplier and archived_at is null;
create index parties_name_trgm on public.parties using gin (name extensions.gin_trgm_ops);
select public.attach_tenant_triggers('public.parties');

-- ---------------------------------------------------------------- RLS
alter table public.units enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.hs_codes enable row level security;
alter table public.warehouses enable row level security;
alter table public.products enable row level security;
alter table public.product_units enable row level security;
alter table public.parties enable row level security;

-- Read: every member. Write: role sets below (owner/admin always pass has_org_role).
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('units', '{inventory}'),
      ('categories', '{inventory}'),
      ('brands', '{inventory}'),
      ('warehouses', '{inventory}'),
      ('products', '{inventory}'),
      ('product_units', '{inventory}'),
      ('hs_codes', '{accountant,inventory}'),
      ('parties', '{accountant,sales,inventory}')
    ) as v(tbl, roles)
  loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_org_member(organization_id))',
      t.tbl || '_select', t.tbl);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_org_role(organization_id, %L))',
      t.tbl || '_insert', t.tbl, t.roles);
    execute format('create policy %I on public.%I for update to authenticated using (public.has_org_role(organization_id, %L)) with check (public.has_org_role(organization_id, %L))',
      t.tbl || '_update', t.tbl, t.roles, t.roles);
    execute format('revoke all on public.%I from anon', t.tbl);
  end loop;
end $$;

-- Hard deletes: lookups may be deleted while unreferenced (FKs restrict otherwise);
-- products and parties are archived only (they will be referenced by invoices).
create policy units_delete on public.units for delete to authenticated
  using (public.has_org_role(organization_id, '{inventory}') and not is_system);
create policy categories_delete on public.categories for delete to authenticated
  using (public.has_org_role(organization_id, '{inventory}'));
create policy brands_delete on public.brands for delete to authenticated
  using (public.has_org_role(organization_id, '{inventory}'));
create policy warehouses_delete on public.warehouses for delete to authenticated
  using (public.has_org_role(organization_id, '{inventory}'));
create policy hs_codes_delete on public.hs_codes for delete to authenticated
  using (public.has_org_role(organization_id, '{accountant,inventory}'));
create policy product_units_delete on public.product_units for delete to authenticated
  using (public.has_org_role(organization_id, '{inventory}'));
revoke delete on public.products, public.parties from authenticated;
