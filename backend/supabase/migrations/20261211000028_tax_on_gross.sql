-- 0028 · Taxes charged on the value including earlier taxes
--
--   tax_types.on_gross: a percentage tax is charged on value + every tax computed before
--   it (lower "Order on invoices"), e.g. advance income tax (236G/236H) that a petroleum
--   supplier collects at 0.5% of the value including sales tax. Unlike in_base it does
--   not change the base of any other tax. Mirrors packages/shared/src/tax.ts (onGross);
--   parity fixtures cover it.

alter table public.tax_types add column on_gross boolean not null default false;
comment on column public.tax_types.on_gross is
  'Percentage tax charged on value + all taxes before it (e.g. 0.5% advance income tax on value incl. sales tax).';
alter table public.tax_types add constraint tax_types_on_gross_percentage check (not on_gross or kind = 'percentage');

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
  v_a numeric := 1;
  v_b numeric := 0;
  v_ca numeric := 1;
  v_cb numeric := 0;
  v_ga numeric := 1;
  v_gb numeric := 0;
  v_k numeric;
  v_r numeric;
  v_da numeric;
  v_db numeric;
  t jsonb;
  v_taxes jsonb := '[]'::jsonb;
  v_amount numeric;
  v_base numeric;
  v_extra numeric := 0;
  v_gross numeric := 0;
  v_before numeric;
  v_added numeric := 0;
  v_withheld numeric := 0;
  v_residual numeric;
  v_in_base boolean;
  v_on_gross boolean;
  v_exempt boolean;
begin
  -- Pass 1 (inclusive only): target = A × value + B along the chain. A tax's base is
  -- C × value + D: in-base taxes so far (C, D) or, for on-gross taxes, all taxes so far (G).
  if v_inclusive then
    for t in select * from jsonb_array_elements(coalesce(p_input -> 'taxes', '[]'::jsonb)) loop
      continue when coalesce((t ->> 'isExempt')::boolean, false) or t ->> 'treatment' = 'withheld';
      v_in_base := coalesce((t ->> 'inBase')::boolean, false);
      v_on_gross := coalesce((t ->> 'onGross')::boolean, false);
      if t ->> 'kind' = 'per_unit' then
        v_k := round(v_qty_base * coalesce(nullif(t ->> 'ruleQtyFactor', '')::numeric, 1) * (t ->> 'amountPerUnit')::numeric, 2);
        v_b := v_b + v_k;
        v_gb := v_gb + v_k;
        if v_in_base then v_cb := v_cb + v_k; end if;
      else
        v_r := coalesce((t ->> 'rate')::numeric, 0) / 100;
        if v_on_gross then
          v_da := v_ga * v_r; v_db := v_gb * v_r;
        else
          v_da := v_ca * v_r; v_db := v_cb * v_r;
        end if;
        v_a := v_a + v_da;
        v_b := v_b + v_db;
        v_ga := v_ga + v_da;
        v_gb := v_gb + v_db;
        if v_in_base then v_ca := v_ca + v_da; v_cb := v_cb + v_db; end if;
      end if;
    end loop;
    v_value := round((v_target - v_b) / v_a, 2);
  else
    v_value := v_target;
  end if;

  -- Pass 2: each tax on value + earlier in-base taxes (or + all earlier taxes when on-gross),
  -- or on quantity. 'before' = what this tax saw on top of value (to restate the base later).
  for t in select * from jsonb_array_elements(coalesce(p_input -> 'taxes', '[]'::jsonb)) loop
    v_exempt := coalesce((t ->> 'isExempt')::boolean, false);
    v_before := case when coalesce((t ->> 'onGross')::boolean, false) then v_gross else v_extra end;
    if v_exempt then
      v_amount := 0;
      v_base := case when t ->> 'kind' = 'per_unit' then 0 else v_value + v_before end;
    elsif t ->> 'kind' = 'per_unit' then
      v_base := round(v_qty_base * coalesce(nullif(t ->> 'ruleQtyFactor', '')::numeric, 1), 6);
      v_amount := round(v_base * (t ->> 'amountPerUnit')::numeric, 2);
    else
      v_base := v_value + v_before;
      v_amount := round(v_base * (t ->> 'rate')::numeric / 100, 2);
    end if;
    v_taxes := v_taxes || jsonb_build_object(
      'code', t ->> 'code', 'name', t ->> 'name', 'kind', t ->> 'kind', 'treatment', t ->> 'treatment',
      'rate', t -> 'rate', 'amountPerUnit', t -> 'amountPerUnit',
      'base', v_base, 'amount', v_amount, 'isExempt', v_exempt, 'before', v_before
    );
    if t ->> 'treatment' = 'withheld' then
      v_withheld := v_withheld + v_amount;
    else
      v_added := v_added + v_amount;
      if not v_exempt then
        v_gross := v_gross + v_amount;
        if coalesce((t ->> 'inBase')::boolean, false) then v_extra := v_extra + v_amount; end if;
      end if;
    end if;
  end loop;

  -- Inclusive: absorb the rounding residual into the value so value + taxes = price typed.
  if v_inclusive then
    v_residual := v_target - (v_value + v_added);
    if v_residual <> 0 then
      v_value := v_value + v_residual;
      select coalesce(jsonb_agg(
        case when e ->> 'kind' = 'percentage' then jsonb_set(e, '{base}', to_jsonb(v_value + (e ->> 'before')::numeric)) else e end
        order by ord), '[]'::jsonb)
      into v_taxes
      from jsonb_array_elements(v_taxes) with ordinality as x(e, ord);
    end if;
  end if;
  select coalesce(jsonb_agg(e - 'before' order by ord), '[]'::jsonb) into v_taxes
  from jsonb_array_elements(v_taxes) with ordinality as x(e, ord);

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
    'amountPerUnit', amount_per_unit, 'ruleQtyFactor', rule_qty_factor, 'isExempt', is_exempt, 'ruleId', rule_id,
    'inBase', (select tt.in_base from public.tax_types tt where tt.id = tax_type_id),
    'onGross', (select tt.on_gross from public.tax_types tt where tt.id = tax_type_id)
  ) order by sort_order, code), '[]'::jsonb)
  into v_taxes
  from public.resolve_tax_rules(p_org_id, p_product_id, p_buyer_status, p_doc_kind, p_date);

  return public.compute_tax_line(jsonb_build_object(
    'qty', p_qty, 'factor', v_factor, 'rate', p_rate, 'discount', coalesce(p_discount, 0),
    'inclusive', coalesce(p_inclusive, false), 'taxes', v_taxes
  )) || jsonb_build_object('rules', v_taxes);
end;
$$;

create or replace function public.write_invoice_line(
  p_inv public.invoices,
  p_line_no int,
  p_line jsonb,
  p_tax_date date,
  p_buyer public.party_tax_status
)
returns public.invoice_lines
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products;
  v_pu public.product_units;
  v_unit public.units;
  v_hs public.hs_codes;
  v_taxes jsonb;
  v_bad text;
  v_res jsonb;
  v_line public.invoice_lines;
  t jsonb;
  v_ord int := 0;
begin
  select * into v_product from public.products
  where id = (p_line ->> 'productId')::uuid and organization_id = p_inv.organization_id;
  if not found then raise exception 'Line %: product not found', p_line_no using errcode = 'P0002'; end if;
  select * into v_pu from public.product_units where product_id = v_product.id and unit_id = (p_line ->> 'unitId')::uuid;
  if not found then raise exception 'Line %: unit is not set up for %', p_line_no, v_product.name using errcode = '22023'; end if;
  select * into v_unit from public.units where id = v_pu.unit_id;
  select * into v_hs from public.hs_codes where id = v_product.hs_code_id;

  if p_inv.kind <> 'quotation' and (p_line ->> 'qty')::numeric <= 0 then
    raise exception 'Line %: quantity must be positive', p_line_no using errcode = '22023';
  end if;

  select string_agg(code, ', ') into v_bad
  from public.resolve_tax_rules(p_inv.organization_id, v_product.id, p_buyer, public.invoice_tax_side(p_inv.kind), p_tax_date)
  where kind = 'per_unit' and not is_exempt and rule_qty_factor is null;
  if v_bad is not null then
    raise exception 'Line %: per-unit tax % cannot be converted from % units', p_line_no, v_bad, v_unit.code using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', code, 'name', name, 'kind', kind, 'treatment', treatment, 'rate', rate, 'amountPerUnit', amount_per_unit,
    'ruleQtyFactor', rule_qty_factor, 'isExempt', is_exempt, 'ruleId', rule_id, 'taxTypeId', tax_type_id, 'sortOrder', sort_order,
    'inBase', (select tt.in_base from public.tax_types tt where tt.id = tax_type_id),
    'onGross', (select tt.on_gross from public.tax_types tt where tt.id = tax_type_id)
  ) order by sort_order, code), '[]'::jsonb)
  into v_taxes
  from public.resolve_tax_rules(p_inv.organization_id, v_product.id, p_buyer, public.invoice_tax_side(p_inv.kind), p_tax_date);

  v_res := public.compute_tax_line(jsonb_build_object(
    'qty', p_line ->> 'qty', 'factor', v_pu.factor, 'rate', p_line ->> 'rate',
    'discount', coalesce(nullif(p_line ->> 'discount', ''), '0'),
    'inclusive', p_inv.price_includes_tax, 'taxes', v_taxes
  ));

  insert into public.invoice_lines (
    organization_id, invoice_id, line_no, product_id, unit_id, description, qty, unit_factor, qty_base, rate, discount,
    value, tax_total, withheld_total, line_total, unit_code, hs_code, uom_code, product_name, product_sku, original_line_id
  ) values (
    p_inv.organization_id, p_inv.id, p_line_no, v_product.id, v_unit.id,
    nullif(trim(p_line ->> 'description'), ''),
    (p_line ->> 'qty')::numeric, v_pu.factor, (v_res ->> 'qtyBase')::numeric, (p_line ->> 'rate')::numeric,
    coalesce(nullif(p_line ->> 'discount', '')::numeric, 0),
    (v_res ->> 'value')::numeric, (v_res ->> 'totalAdded')::numeric, (v_res ->> 'totalWithheld')::numeric,
    (v_res ->> 'lineTotal')::numeric, v_unit.code::text, v_hs.code, v_hs.uom_code, v_product.name, v_product.sku::text,
    nullif(p_line ->> 'originalLineId', '')::uuid
  ) returning * into v_line;

  -- snapshot every tax (computed result + the rule that produced it)
  for t in select * from jsonb_array_elements(v_res -> 'taxes') loop
    v_ord := v_ord + 1;
    insert into public.invoice_line_taxes (
      organization_id, invoice_id, line_id, tax_type_id, rule_id, code, name, kind, treatment, rate, amount_per_unit,
      base, amount, is_exempt, sort_order
    ) values (
      p_inv.organization_id, p_inv.id, v_line.id,
      nullif(v_taxes -> (v_ord - 1) ->> 'taxTypeId', '')::uuid, nullif(v_taxes -> (v_ord - 1) ->> 'ruleId', '')::uuid,
      t ->> 'code', t ->> 'name', (t ->> 'kind')::public.tax_kind, (t ->> 'treatment')::public.tax_treatment,
      nullif(t ->> 'rate', '')::numeric, nullif(t ->> 'amountPerUnit', '')::numeric,
      (t ->> 'base')::numeric, (t ->> 'amount')::numeric, (t ->> 'isExempt')::boolean, v_ord
    );
  end loop;
  return v_line;
end;
$$;

create or replace function public.invoice_line_tax_specs(
  p_org_id uuid, p_product_id uuid, p_party_id uuid, p_kind public.invoice_kind, p_date date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_buyer public.party_tax_status;
begin
  if not public.is_org_member(p_org_id) then raise exception 'Not a member' using errcode = '42501'; end if;
  select tax_status into v_buyer from public.parties where id = p_party_id and organization_id = p_org_id;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'code', code, 'name', name, 'kind', kind, 'treatment', treatment, 'rate', rate, 'amountPerUnit', amount_per_unit,
      'ruleQtyFactor', rule_qty_factor, 'isExempt', is_exempt,
      'inBase', (select tt.in_base from public.tax_types tt where tt.id = tax_type_id),
    'onGross', (select tt.on_gross from public.tax_types tt where tt.id = tax_type_id)) order by sort_order, code)
    from public.resolve_tax_rules(p_org_id, p_product_id, coalesce(v_buyer, 'registered'), public.invoice_tax_side(p_kind), p_date)
  ), '[]'::jsonb);
end;
$$;
