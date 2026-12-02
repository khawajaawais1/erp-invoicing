-- =============================================================================
-- 0011 · Tax engine: configurable tax types and dated rules, rule resolution,
--        and the line calculator (must match packages/shared/src/tax.ts exactly)
-- =============================================================================
-- Rate history: a rate change is a NEW rule with a new effective_from; the old
-- rule gets effective_to. Invoices (Phase 4) snapshot the computed taxes per
-- line, so later changes never alter posted documents.
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

-- MUST match TAX_KINDS / TAX_TREATMENTS / TAX_APPLIES_TO in packages/shared/src/constants.ts
create type public.tax_kind as enum ('percentage', 'per_unit');
create type public.tax_treatment as enum ('added', 'withheld');
create type public.tax_applies_to as enum ('sales', 'purchases', 'both');

-- ---------------------------------------------------------------- tax_types
create table public.tax_types (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code extensions.citext not null check (code ~ '^[A-Za-z0-9_]{1,12}$'),
  name text not null check (char_length(name) between 1 and 80),
  kind public.tax_kind not null,
  treatment public.tax_treatment not null default 'added',
  applies_to public.tax_applies_to not null default 'both',
  sort_order smallint not null default 100,
  is_active boolean not null default true,
  description text check (char_length(description) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, code)
);
select public.attach_tenant_triggers('public.tax_types');

-- Index-safe scope keys. Enum→text casts are only STABLE in Postgres; these wrappers are
-- IMMUTABLE because our enum labels are never renamed (a rename would need a migration
-- that rebuilds the constraint anyway).
create or replace function public.tax_scope_key(p_category public.tax_category, p_buyer public.party_tax_status)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(p_category::text, '*') || '/' || coalesce(p_buyer::text, '*');
$$;

-- ---------------------------------------------------------------- tax_rules
create table public.tax_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  tax_type_id uuid not null,
  -- percentage types use rate; per_unit types use amount_per_unit + unit_id
  rate numeric(9, 4) check (rate between 0 and 100),
  amount_per_unit numeric(18, 6) check (amount_per_unit >= 0),
  unit_id uuid,
  -- exempt: the tax does not apply (and blocks less specific rules); reported as exempt
  is_exempt boolean not null default false,
  -- Scope (null = any). Specificity: product 8 > HS code 4 > category 2 > buyer status 1.
  product_id uuid,
  hs_code_id uuid,
  tax_category public.tax_category,
  buyer_status public.party_tax_status,
  effective_from date not null,
  effective_to date,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  foreign key (organization_id, tax_type_id) references public.tax_types (organization_id, id) on delete cascade,
  foreign key (organization_id, unit_id) references public.units (organization_id, id) on delete restrict,
  foreign key (organization_id, product_id) references public.products (organization_id, id) on delete cascade,
  foreign key (organization_id, hs_code_id) references public.hs_codes (organization_id, id) on delete cascade,
  check (effective_to is null or effective_to >= effective_from),
  check (is_exempt or rate is not null or amount_per_unit is not null),
  check (amount_per_unit is null or unit_id is not null),
  -- Two rules of the same type with the same scope may not overlap in time:
  -- otherwise "which rate applies on 15 March?" would be ambiguous.
  constraint tax_rules_no_overlap exclude using gist (
    organization_id with =,
    tax_type_id with =,
    (coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid)) with =,
    (coalesce(hs_code_id, '00000000-0000-0000-0000-000000000000'::uuid)) with =,
    (public.tax_scope_key(tax_category, buyer_status)) with =,
    daterange(effective_from, effective_to, '[]') with &&
  )
);
create index tax_rules_lookup_idx on public.tax_rules (organization_id, tax_type_id, effective_from desc);
select public.attach_tenant_triggers('public.tax_rules');

-- The rule's shape must match its tax type's kind.
create or replace function public.tg_tax_rules_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind public.tax_kind;
begin
  select kind into v_kind from public.tax_types where id = new.tax_type_id;
  if new.is_exempt then
    new.rate := null;
    new.amount_per_unit := null;
    new.unit_id := null;
  elsif v_kind = 'percentage' then
    if new.rate is null then raise exception 'Enter a rate %%' using errcode = '23514'; end if;
    new.amount_per_unit := null;
    new.unit_id := null;
  else
    if new.amount_per_unit is null or new.unit_id is null then
      raise exception 'Enter an amount and the unit it is charged per' using errcode = '23514';
    end if;
    new.rate := null;
  end if;
  return new;
end;
$$;
create trigger tax_rules_validate before insert or update on public.tax_rules
  for each row execute function public.tg_tax_rules_validate();

-- ---------------------------------------------------------------- RLS
alter table public.tax_types enable row level security;
alter table public.tax_rules enable row level security;
do $$
declare t text;
begin
  foreach t in array array['tax_types', 'tax_rules'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_org_member(organization_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_org_role(organization_id, ''{accountant}''))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.has_org_role(organization_id, ''{accountant}'')) with check (public.has_org_role(organization_id, ''{accountant}''))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_org_role(organization_id, ''{accountant}''))', t || '_delete', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- defaults
-- Sales Tax (default + zero-rated + exempt), Further Tax for unregistered buyers,
-- and a per-liter Petroleum Levy type with no rate (the business enters it).
create or replace function public.seed_default_taxes(p_org_id uuid, p_sales_rate numeric, p_further_rate numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_st uuid;
  v_ft uuid;
  v_from constant date := date '2000-01-01';
begin
  if exists (select 1 from public.tax_types where organization_id = p_org_id) then
    return;
  end if;

  insert into public.tax_types (organization_id, code, name, kind, treatment, applies_to, sort_order, description)
  values (p_org_id, 'ST', 'Sales Tax', 'percentage', 'added', 'both', 10, 'General sales tax on the value of supply.')
  returning id into v_st;
  insert into public.tax_types (organization_id, code, name, kind, treatment, applies_to, sort_order, description)
  values (p_org_id, 'FT', 'Further Tax', 'percentage', 'added', 'sales', 20, 'Additional tax on supplies to unregistered buyers.')
  returning id into v_ft;
  insert into public.tax_types (organization_id, code, name, kind, treatment, applies_to, sort_order, description)
  values (p_org_id, 'PL', 'Petroleum Levy', 'per_unit', 'added', 'sales', 30, 'Fixed levy per liter. Add a rule with the current rate.');

  insert into public.tax_rules (organization_id, tax_type_id, rate, effective_from, notes)
  values (p_org_id, v_st, coalesce(p_sales_rate, 18), v_from, 'Standard rate');
  insert into public.tax_rules (organization_id, tax_type_id, tax_category, rate, effective_from, notes)
  values (p_org_id, v_st, 'zero_rated', 0, v_from, 'Zero-rated supplies');
  insert into public.tax_rules (organization_id, tax_type_id, tax_category, is_exempt, effective_from, notes)
  values (p_org_id, v_st, 'exempt', true, v_from, 'Exempt supplies');
  insert into public.tax_rules (organization_id, tax_type_id, tax_category, buyer_status, rate, effective_from, notes)
  values (p_org_id, v_ft, 'standard', 'unregistered', coalesce(p_further_rate, 4), v_from, 'Standard-rated sales to unregistered buyers');
end;
$$;
revoke all on function public.seed_default_taxes(uuid, numeric, numeric) from public, anon, authenticated;

create or replace function public.tg_organizations_seed_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.seed_organization_defaults(new.id);
  perform public.seed_default_taxes(
    new.id,
    nullif(new.settings ->> 'default_sales_tax_rate', '')::numeric,
    nullif(new.settings ->> 'default_further_tax_rate', '')::numeric
  );
  return null;
end;
$$;

-- Backfill organizations created before this migration (uses their onboarding rates).
select public.seed_default_taxes(
  id,
  nullif(settings ->> 'default_sales_tax_rate', '')::numeric,
  nullif(settings ->> 'default_further_tax_rate', '')::numeric
) from public.organizations;

-- ---------------------------------------------------------------- calculator (pure)
-- Input JSON (same shape as TaxLineInput in packages/shared/src/tax.ts):
--   { "qty": "2", "factor": "200", "rate": "70000", "discount": "0", "inclusive": false,
--     "taxes": [ { "code","name","kind","treatment","rate","amountPerUnit","ruleQtyFactor","isExempt" } ] }
-- qty is in the selling unit; factor converts it to base units; rate is per selling
-- unit; ruleQtyFactor converts BASE units into the per-unit tax's unit.
-- Output: { value, qtyBase, taxes:[{code,name,kind,treatment,rate,amountPerUnit,base,amount,isExempt}],
--           totalAdded, totalWithheld, lineTotal } — amounts rounded HALF-UP to 2 dp per tax.
create or replace function public.compute_tax_line(p_input jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_qty numeric := (p_input ->> 'qty')::numeric;
  v_factor numeric := coalesce(nullif(p_input ->> 'factor', '')::numeric, 1);
  v_rate numeric := (p_input ->> 'rate')::numeric;
  v_discount numeric := coalesce(nullif(p_input ->> 'discount', '')::numeric, 0);
  v_inclusive boolean := coalesce((p_input ->> 'inclusive')::boolean, false);
  v_qty_base numeric := round(v_qty * v_factor, 6);
  v_target numeric := round(v_qty * v_rate - v_discount, 2);
  v_value numeric;
  v_fixed numeric := 0;
  v_pct numeric := 0;
  t jsonb;
  v_taxes jsonb := '[]'::jsonb;
  v_amount numeric;
  v_base numeric;
  v_added numeric := 0;
  v_withheld numeric := 0;
  v_residual numeric;
begin
  -- Pass 1 (inclusive only): fixed per-unit amounts and total % of ADDED taxes.
  if v_inclusive then
    for t in select * from jsonb_array_elements(coalesce(p_input -> 'taxes', '[]'::jsonb)) loop
      continue when coalesce((t ->> 'isExempt')::boolean, false) or t ->> 'treatment' = 'withheld';
      if t ->> 'kind' = 'per_unit' then
        v_fixed := v_fixed + round(v_qty_base * coalesce(nullif(t ->> 'ruleQtyFactor', '')::numeric, 1) * (t ->> 'amountPerUnit')::numeric, 2);
      else
        v_pct := v_pct + (t ->> 'rate')::numeric;
      end if;
    end loop;
    v_value := round((v_target - v_fixed) / (1 + v_pct / 100), 2);
  else
    v_value := v_target;
  end if;

  -- Pass 2: each tax on the (final) value / quantity.
  for t in select * from jsonb_array_elements(coalesce(p_input -> 'taxes', '[]'::jsonb)) loop
    if coalesce((t ->> 'isExempt')::boolean, false) then
      v_amount := 0;
      v_base := case when t ->> 'kind' = 'per_unit' then 0 else v_value end;
    elsif t ->> 'kind' = 'per_unit' then
      v_base := round(v_qty_base * coalesce(nullif(t ->> 'ruleQtyFactor', '')::numeric, 1), 6);
      v_amount := round(v_base * (t ->> 'amountPerUnit')::numeric, 2);
    else
      v_base := v_value;
      v_amount := round(v_value * (t ->> 'rate')::numeric / 100, 2);
    end if;
    if t ->> 'treatment' = 'withheld' then
      v_withheld := v_withheld + v_amount;
    else
      v_added := v_added + v_amount;
    end if;
    v_taxes := v_taxes || jsonb_build_object(
      'code', t ->> 'code', 'name', t ->> 'name', 'kind', t ->> 'kind', 'treatment', t ->> 'treatment',
      'rate', t -> 'rate', 'amountPerUnit', t -> 'amountPerUnit',
      'base', v_base, 'amount', v_amount, 'isExempt', coalesce((t ->> 'isExempt')::boolean, false)
    );
  end loop;

  -- Inclusive: absorb the rounding residual into the value so value + taxes = price typed.
  if v_inclusive then
    v_residual := v_target - (v_value + v_added);
    if v_residual <> 0 then
      v_value := v_value + v_residual;
      -- % taxes keep the amounts computed above; the recorded base of every % tax follows the value.
      select coalesce(jsonb_agg(
        case when e ->> 'kind' = 'percentage' then jsonb_set(e, '{base}', to_jsonb(v_value)) else e end
        order by ord), '[]'::jsonb)
      into v_taxes
      from jsonb_array_elements(v_taxes) with ordinality as x(e, ord);
    end if;
  end if;

  return jsonb_build_object(
    'qtyBase', v_qty_base,
    'value', v_value,
    'taxes', v_taxes,
    'totalAdded', v_added,
    'totalWithheld', v_withheld,
    'lineTotal', v_value + v_added
  );
end;
$$;

-- ---------------------------------------------------------------- resolver
-- Winning rule per tax type for one product / buyer / document date.
-- SECURITY INVOKER: runs with the caller's RLS.
create or replace function public.resolve_tax_rules(
  p_org_id uuid,
  p_product_id uuid,
  p_buyer_status public.party_tax_status,
  p_doc_kind text,          -- 'sale' | 'purchase'
  p_date date
)
returns table (
  tax_type_id uuid, code text, name text, kind public.tax_kind, treatment public.tax_treatment, sort_order smallint,
  rule_id uuid, rate numeric, amount_per_unit numeric, unit_id uuid, is_exempt boolean, rule_qty_factor numeric
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_product public.products;
  v_base public.units;
begin
  if p_doc_kind not in ('sale', 'purchase') then
    raise exception 'Unknown document kind %', p_doc_kind using errcode = '22023';
  end if;
  select * into v_product from public.products where id = p_product_id and organization_id = p_org_id;
  if not found then raise exception 'Product not found' using errcode = 'P0002'; end if;
  select * into v_base from public.units where id = v_product.base_unit_id;

  return query
  with candidates as (
    select
      tt.id as tt_id, tt.code::text as tt_code, tt.name as tt_name, tt.kind as tt_kind, tt.treatment as tt_treatment,
      tt.sort_order as tt_sort, r.*,
      (case when r.product_id is not null then 8 else 0 end
       + case when r.hs_code_id is not null then 4 else 0 end
       + case when r.tax_category is not null then 2 else 0 end
       + case when r.buyer_status is not null then 1 else 0 end) as specificity
    from public.tax_types tt
    join public.tax_rules r on r.tax_type_id = tt.id
    where tt.organization_id = p_org_id
      and tt.is_active
      and (tt.applies_to = 'both' or (tt.applies_to = 'sales' and p_doc_kind = 'sale') or (tt.applies_to = 'purchases' and p_doc_kind = 'purchase'))
      and r.effective_from <= p_date
      and (r.effective_to is null or r.effective_to >= p_date)
      and (r.product_id is null or r.product_id = v_product.id)
      and (r.hs_code_id is null or r.hs_code_id = v_product.hs_code_id)
      and (r.tax_category is null or r.tax_category = v_product.tax_category)
      and (r.buyer_status is null or r.buyer_status = p_buyer_status)
  ),
  winners as (
    select distinct on (c.tt_id) c.*
    from candidates c
    order by c.tt_id, c.specificity desc, c.effective_from desc
  )
  select
    w.tt_id, w.tt_code, w.tt_name, w.tt_kind, w.tt_treatment, w.tt_sort,
    w.id, w.rate, w.amount_per_unit, w.unit_id, w.is_exempt,
    case
      when w.tt_kind <> 'per_unit' or w.is_exempt then null
      -- same unit as the product base unit
      when w.unit_id = v_base.id then 1::numeric
      -- same dimension (L ↔ m3 ↔ gal, kg ↔ ton): convert via unit factors
      when (select u.dimension from public.units u where u.id = w.unit_id) = v_base.dimension
        then v_base.factor / (select u.factor from public.units u where u.id = w.unit_id)
      -- a packaging unit of this product (e.g. levy per drum)
      when exists (select 1 from public.product_units pu where pu.product_id = v_product.id and pu.unit_id = w.unit_id)
        then 1 / (select pu.factor from public.product_units pu where pu.product_id = v_product.id and pu.unit_id = w.unit_id)
      else null
    end
  from winners w
  order by w.tt_sort, w.tt_code;
end;
$$;

-- Resolve + compute for one line (calculator now; invoices in Phase 4).
create or replace function public.preview_line_tax(
  p_org_id uuid,
  p_product_id uuid,
  p_unit_id uuid,
  p_qty numeric,
  p_rate numeric,
  p_discount numeric default 0,
  p_inclusive boolean default false,
  p_buyer_status public.party_tax_status default 'registered',
  p_doc_kind text default 'sale',
  p_date date default current_date
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_factor numeric;
  v_taxes jsonb;
  v_bad text;
begin
  if not public.is_org_member(p_org_id) then
    raise exception 'Not a member of this organization' using errcode = '42501';
  end if;
  select factor into v_factor from public.product_units where product_id = p_product_id and unit_id = p_unit_id;
  if v_factor is null then raise exception 'This unit is not set up for the product' using errcode = '22023'; end if;

  select string_agg(code, ', ') into v_bad
  from public.resolve_tax_rules(p_org_id, p_product_id, p_buyer_status, p_doc_kind, p_date)
  where kind = 'per_unit' and not is_exempt and rule_qty_factor is null;
  if v_bad is not null then
    raise exception 'Per-unit tax % is set in a unit that cannot be converted from this product''s unit', v_bad using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', code, 'name', name, 'kind', kind, 'treatment', treatment, 'rate', rate,
    'amountPerUnit', amount_per_unit, 'ruleQtyFactor', rule_qty_factor, 'isExempt', is_exempt, 'ruleId', rule_id
  ) order by sort_order, code), '[]'::jsonb)
  into v_taxes
  from public.resolve_tax_rules(p_org_id, p_product_id, p_buyer_status, p_doc_kind, p_date);

  return public.compute_tax_line(jsonb_build_object(
    'qty', p_qty, 'factor', v_factor, 'rate', p_rate, 'discount', coalesce(p_discount, 0),
    'inclusive', coalesce(p_inclusive, false), 'taxes', v_taxes
  )) || jsonb_build_object('rules', v_taxes);
end;
$$;

-- ---------------------------------------------------------------- change a rate (atomic)
-- Ends the rule the day before p_from and creates the new rate with the same scope.
create or replace function public.change_tax_rate(
  p_rule_id uuid,
  p_from date,
  p_rate numeric default null,
  p_amount_per_unit numeric default null,
  p_is_exempt boolean default false,
  p_notes text default null
)
returns public.tax_rules
language plpgsql
set search_path = ''
as $$
declare
  v_old public.tax_rules;
  v_new public.tax_rules;
begin
  -- Check permission first: FOR UPDATE applies update-RLS and would hide the row.
  select * into v_old from public.tax_rules where id = p_rule_id;
  if not found then raise exception 'Rule not found' using errcode = 'P0002'; end if;
  if not public.has_org_role(v_old.organization_id, '{accountant}') then
    raise exception 'Only owners, admins and accountants can change tax rates' using errcode = '42501';
  end if;
  select * into v_old from public.tax_rules where id = p_rule_id for update;
  if p_from <= v_old.effective_from then
    raise exception 'The new rate must start after %', v_old.effective_from using errcode = '22023';
  end if;
  if v_old.effective_to is not null and p_from > v_old.effective_to + 1 then
    raise exception 'This rule already ended on %', v_old.effective_to using errcode = '22023';
  end if;

  update public.tax_rules set effective_to = p_from - 1 where id = v_old.id;
  insert into public.tax_rules (
    organization_id, tax_type_id, rate, amount_per_unit, unit_id, is_exempt,
    product_id, hs_code_id, tax_category, buyer_status, effective_from, effective_to, notes
  ) values (
    v_old.organization_id, v_old.tax_type_id, p_rate, p_amount_per_unit, v_old.unit_id, coalesce(p_is_exempt, false),
    v_old.product_id, v_old.hs_code_id, v_old.tax_category, v_old.buyer_status, p_from, v_old.effective_to,
    coalesce(p_notes, v_old.notes)
  ) returning * into v_new;
  return v_new;
end;
$$;

revoke all on function public.change_tax_rate(uuid, date, numeric, numeric, boolean, text) from public, anon;
grant execute on function public.change_tax_rate(uuid, date, numeric, numeric, boolean, text) to authenticated;
revoke all on function public.compute_tax_line(jsonb) from public, anon;
revoke all on function public.resolve_tax_rules(uuid, uuid, public.party_tax_status, text, date) from public, anon;
revoke all on function public.preview_line_tax(uuid, uuid, uuid, numeric, numeric, numeric, boolean, public.party_tax_status, text, date) from public, anon;
grant execute on function public.compute_tax_line(jsonb) to authenticated;
grant execute on function public.resolve_tax_rules(uuid, uuid, public.party_tax_status, text, date) to authenticated;
grant execute on function public.preview_line_tax(uuid, uuid, uuid, numeric, numeric, numeric, boolean, public.party_tax_status, text, date) to authenticated;
