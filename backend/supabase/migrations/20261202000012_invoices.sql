-- =============================================================================
-- 0012 · Sales & purchase documents (Phase 4A)
--   invoices (sale, purchase, quotation, credit_note, debit_note), lines,
--   per-line tax snapshots; save / post / return / cancel / convert RPCs.
-- =============================================================================
-- All writes go through SECURITY DEFINER RPCs that check roles; clients only read
-- (RLS). Posting is one transaction: recompute taxes for the document date,
-- freeze party + taxes, assign a gap-free number, write stock movements, lock.
-- Any failure (e.g. insufficient stock) rolls back everything, number included.
-- =============================================================================

-- MUST match INVOICE_KINDS / INVOICE_STATUSES in packages/shared/src/constants.ts
create type public.invoice_kind as enum ('sale', 'purchase', 'quotation', 'credit_note', 'debit_note');
create type public.invoice_status as enum ('draft', 'posted', 'partially_paid', 'paid', 'cancelled', 'converted');

alter table public.parties
  add column payment_terms_days smallint not null default 0 check (payment_terms_days between 0 and 365);

-- Today's date in the organization's time zone (Pakistan is UTC+5: at 01:00 PKT
-- the UTC date is still yesterday). Used for server-created documents and overdue.
create or replace function public.org_today(p_org_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone coalesce((select o.timezone from public.organizations o where o.id = p_org_id), 'UTC'))::date;
$$;
grant execute on function public.org_today(uuid) to authenticated;

-- ---------------------------------------------------------------- invoices
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind public.invoice_kind not null,
  status public.invoice_status not null default 'draft',
  number text,
  fiscal_year integer,
  doc_date date not null default current_date,
  due_date date,
  party_id uuid not null,
  warehouse_id uuid,
  price_includes_tax boolean not null default false,
  -- Frozen at posting (drafts show live party data).
  buyer_status public.party_tax_status,
  party_snapshot jsonb,
  supplier_reference text check (char_length(supplier_reference) <= 60),
  original_invoice_id uuid,
  converted_from_id uuid,
  notes text check (char_length(notes) <= 2000),
  terms text check (char_length(terms) <= 2000),
  value_total numeric(18, 4) not null default 0,
  tax_total numeric(18, 4) not null default 0,
  withheld_total numeric(18, 4) not null default 0,
  grand_total numeric(18, 4) not null default 0,
  amount_paid numeric(18, 4) not null default 0,
  credited_total numeric(18, 4) not null default 0,
  balance numeric(18, 4) generated always as (grand_total - amount_paid - credited_total) stored,
  posted_at timestamptz,
  posted_by uuid references auth.users (id) on delete set null,
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users (id) on delete set null,
  cancel_reason text check (char_length(cancel_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  foreign key (organization_id, party_id) references public.parties (organization_id, id) on delete restrict,
  foreign key (organization_id, warehouse_id) references public.warehouses (organization_id, id) on delete restrict,
  foreign key (organization_id, original_invoice_id) references public.invoices (organization_id, id) on delete restrict,
  foreign key (organization_id, converted_from_id) references public.invoices (organization_id, id) on delete set null (converted_from_id),
  check (due_date is null or due_date >= doc_date),
  check (kind not in ('credit_note', 'debit_note') or original_invoice_id is not null),
  -- drafts have no number; everything else does, except quotations closed before being issued
  check (status <> 'draft' or number is null),
  check (status = 'draft' or number is not null or (kind = 'quotation' and status in ('converted', 'cancelled')))
);
create unique index invoices_number_unique on public.invoices (organization_id, kind, number) where number is not null;
create unique index invoices_supplier_ref_unique on public.invoices (organization_id, party_id, lower(supplier_reference))
  where kind = 'purchase' and supplier_reference is not null and status <> 'cancelled';
create index invoices_list_idx on public.invoices (organization_id, kind, doc_date desc);
create index invoices_party_idx on public.invoices (organization_id, party_id, doc_date desc);
create index invoices_status_idx on public.invoices (organization_id, kind, status);
create index invoices_original_idx on public.invoices (original_invoice_id) where original_invoice_id is not null;
select public.attach_tenant_triggers('public.invoices');

-- ---------------------------------------------------------------- lines
create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  invoice_id uuid not null,
  line_no smallint not null check (line_no between 1 and 500),
  product_id uuid not null,
  unit_id uuid not null,
  description text check (char_length(description) <= 500),
  qty numeric(18, 6) not null check (qty > 0),           -- always positive; direction comes from the kind
  unit_factor numeric(24, 12) not null check (unit_factor > 0),
  qty_base numeric(18, 6) not null,
  rate numeric(18, 4) not null check (rate >= 0),          -- per selling unit
  discount numeric(18, 4) not null default 0 check (discount >= 0),
  value numeric(18, 4) not null default 0,
  tax_total numeric(18, 4) not null default 0,
  withheld_total numeric(18, 4) not null default 0,
  line_total numeric(18, 4) not null default 0,
  -- snapshots for printing / returns / reports
  unit_code text,
  hs_code text,
  uom_code text,
  product_name text,
  product_sku text,
  original_line_id uuid,
  unit_cost numeric(18, 6),                                -- per base unit, set at posting (COGS / purchase cost)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (invoice_id, line_no),
  foreign key (organization_id, invoice_id) references public.invoices (organization_id, id) on delete cascade,
  foreign key (organization_id, product_id) references public.products (organization_id, id) on delete restrict,
  foreign key (organization_id, unit_id) references public.units (organization_id, id) on delete restrict,
  foreign key (organization_id, original_line_id) references public.invoice_lines (organization_id, id) on delete restrict
);
create index invoice_lines_invoice_idx on public.invoice_lines (invoice_id, line_no);
create index invoice_lines_product_idx on public.invoice_lines (organization_id, product_id);
create index invoice_lines_original_idx on public.invoice_lines (original_line_id) where original_line_id is not null;
create trigger invoice_lines_audit_columns before insert or update on public.invoice_lines
  for each row execute function public.tg_set_audit_columns();
create trigger invoice_lines_lock_org before update on public.invoice_lines
  for each row execute function public.tg_lock_organization_id();

-- ---------------------------------------------------------------- line tax snapshots
create table public.invoice_line_taxes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  invoice_id uuid not null,
  line_id uuid not null,
  tax_type_id uuid,          -- no FK: snapshots must survive config changes
  rule_id uuid,
  code text not null,
  name text not null,
  kind public.tax_kind not null,
  treatment public.tax_treatment not null,
  rate numeric(9, 4),
  amount_per_unit numeric(18, 6),
  base numeric(18, 6) not null,
  amount numeric(18, 4) not null,
  is_exempt boolean not null default false,
  sort_order smallint not null default 0,
  foreign key (organization_id, line_id) references public.invoice_lines (organization_id, id) on delete cascade,
  foreign key (organization_id, invoice_id) references public.invoices (organization_id, id) on delete cascade
);
create index invoice_line_taxes_line_idx on public.invoice_line_taxes (line_id);
create index invoice_line_taxes_invoice_idx on public.invoice_line_taxes (organization_id, invoice_id);

-- ---------------------------------------------------------------- immutability guard
-- Defence in depth (writes already go through RPCs): once posted, only status,
-- payment/credit totals and cancellation fields may change.
create or replace function public.tg_invoices_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Only drafts can be deleted' using errcode = '42501';
    end if;
    return old;
  end if;
  if old.status <> 'draft' and current_setting('erp.posting', true) is distinct from 'on' then
    if (to_jsonb(new) - array['status', 'amount_paid', 'credited_total', 'balance', 'cancelled_at', 'cancelled_by', 'cancel_reason', 'updated_at', 'updated_by'])
       is distinct from
       (to_jsonb(old) - array['status', 'amount_paid', 'credited_total', 'balance', 'cancelled_at', 'cancelled_by', 'cancel_reason', 'updated_at', 'updated_by']) then
      raise exception 'Posted documents cannot be edited; issue a credit or debit note instead' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger invoices_guard before update or delete on public.invoices
  for each row execute function public.tg_invoices_guard();

create or replace function public.tg_invoice_lines_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status public.invoice_status;
begin
  select status into v_status from public.invoices where id = coalesce(new.invoice_id, old.invoice_id);
  if v_status is not null and v_status <> 'draft' and current_setting('erp.posting', true) is distinct from 'on' then
    raise exception 'Lines of posted documents cannot be changed' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger invoice_lines_guard before insert or update or delete on public.invoice_lines
  for each row execute function public.tg_invoice_lines_guard();
create trigger invoice_line_taxes_guard before insert or update or delete on public.invoice_line_taxes
  for each row execute function public.tg_invoice_lines_guard();

-- ---------------------------------------------------------------- RLS (read-only for clients)
alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;
alter table public.invoice_line_taxes enable row level security;
create policy invoices_select on public.invoices for select to authenticated using (public.is_org_member(organization_id));
create policy invoice_lines_select on public.invoice_lines for select to authenticated using (public.is_org_member(organization_id));
create policy invoice_line_taxes_select on public.invoice_line_taxes for select to authenticated using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.invoices, public.invoice_lines, public.invoice_line_taxes from anon, authenticated;
revoke all on public.invoices, public.invoice_lines, public.invoice_line_taxes from anon;

-- ---------------------------------------------------------------- helpers
-- Roles allowed to write each document kind (owner/admin always pass has_org_role).
create or replace function public.invoice_roles(p_kind public.invoice_kind)
returns public.org_role[]
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind in ('sale', 'quotation', 'credit_note') then '{accountant,sales}'::public.org_role[]
    else '{accountant,inventory}'::public.org_role[]
  end;
$$;

create or replace function public.invoice_doc_type(p_kind public.invoice_kind)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind when 'sale' then 'INV' when 'purchase' then 'PUR' when 'quotation' then 'QT'
                     when 'credit_note' then 'CN' else 'DN' end;
$$;

-- Tax side of a document kind for the tax engine.
create or replace function public.invoice_tax_side(p_kind public.invoice_kind)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_kind in ('purchase', 'debit_note') then 'purchase' else 'sale' end;
$$;

create or replace function public.assert_invoice_role(p_org_id uuid, p_kind public.invoice_kind)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_org_role(p_org_id, public.invoice_roles(p_kind)) then
    raise exception 'Your role cannot change % documents', replace(p_kind::text, '_', ' ') using errcode = '42501';
  end if;
end;
$$;

-- Price one line with the tax engine and write it with its tax snapshot.
-- Uses the document's date and buyer status (for returns: the ORIGINAL document's).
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
    'ruleQtyFactor', rule_qty_factor, 'isExempt', is_exempt, 'ruleId', rule_id, 'taxTypeId', tax_type_id, 'sortOrder', sort_order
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
revoke all on function public.write_invoice_line(public.invoices, int, jsonb, date, public.party_tax_status) from public, anon, authenticated;

-- Recompute header totals from lines.
create or replace function public.refresh_invoice_totals(p_invoice_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.invoices i set
    value_total = coalesce(s.v, 0), tax_total = coalesce(s.t, 0), withheld_total = coalesce(s.w, 0), grand_total = coalesce(s.g, 0)
  from (select sum(value) v, sum(tax_total) t, sum(withheld_total) w, sum(line_total) g
        from public.invoice_lines where invoice_id = p_invoice_id) s
  where i.id = p_invoice_id;
$$;
revoke all on function public.refresh_invoice_totals(uuid) from public, anon, authenticated;

-- Tax context: returns use the original document's date and buyer status.
create or replace function public.invoice_tax_context(p_inv public.invoices, out tax_date date, out buyer public.party_tax_status)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_orig public.invoices;
begin
  if p_inv.original_invoice_id is not null then
    select * into v_orig from public.invoices where id = p_inv.original_invoice_id;
    tax_date := v_orig.doc_date;
    buyer := coalesce(v_orig.buyer_status, (select tax_status from public.parties where id = v_orig.party_id));
  else
    tax_date := p_inv.doc_date;
    buyer := (select tax_status from public.parties where id = p_inv.party_id);
  end if;
end;
$$;
revoke all on function public.invoice_tax_context(public.invoices) from public, anon, authenticated;

-- ---------------------------------------------------------------- save draft
-- Payload: { id?, organizationId, kind, partyId, warehouseId?, docDate, dueDate?, priceIncludesTax,
--            supplierReference?, notes?, terms?, lines: [{ productId, unitId, qty, rate, discount?, description?, originalLineId? }] }
create or replace function public.save_invoice(p_payload jsonb)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p_payload ->> 'organizationId')::uuid;
  v_id uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_kind public.invoice_kind;
  v_inv public.invoices;
  v_party public.parties;
  v_ctx record;
  v_line jsonb;
  v_n int := 0;
  v_terms smallint;
begin
  if v_id is not null then
    select * into v_inv from public.invoices where id = v_id and organization_id = v_org for update;
    if not found then raise exception 'Document not found' using errcode = 'P0002'; end if;
    if v_inv.status <> 'draft' then raise exception 'Only drafts can be edited' using errcode = '42501'; end if;
    v_kind := v_inv.kind;
  else
    v_kind := (p_payload ->> 'kind')::public.invoice_kind;
    if v_kind in ('credit_note', 'debit_note') then
      raise exception 'Create credit and debit notes from the original document' using errcode = '22023';
    end if;
  end if;
  perform public.assert_invoice_role(v_org, v_kind);

  select * into v_party from public.parties where id = (p_payload ->> 'partyId')::uuid and organization_id = v_org;
  if not found then raise exception 'Choose a customer or supplier' using errcode = '22023'; end if;
  if v_kind in ('sale', 'quotation') and not v_party.is_customer then
    raise exception '% is not a customer', v_party.name using errcode = '22023';
  end if;
  if v_kind = 'purchase' and not v_party.is_supplier then
    raise exception '% is not a supplier', v_party.name using errcode = '22023';
  end if;
  if v_id is not null and v_kind in ('credit_note', 'debit_note') and v_party.id <> v_inv.party_id then
    raise exception 'A return keeps the original party' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload -> 'lines') <> 'array' or jsonb_array_length(p_payload -> 'lines') = 0 then
    raise exception 'Add at least one line' using errcode = '22023';
  end if;
  if jsonb_array_length(p_payload -> 'lines') > 500 then
    raise exception 'A document can have at most 500 lines' using errcode = '22023';
  end if;

  v_terms := v_party.payment_terms_days;
  if v_id is null then
    insert into public.invoices (organization_id, kind, party_id, doc_date)
    values (v_org, v_kind, v_party.id, coalesce(nullif(p_payload ->> 'docDate', '')::date, public.org_today(v_org)))
    returning * into v_inv;
  end if;

  update public.invoices set
    party_id = v_party.id,
    warehouse_id = nullif(p_payload ->> 'warehouseId', '')::uuid,
    doc_date = coalesce(nullif(p_payload ->> 'docDate', '')::date, doc_date),
    due_date = case when v_kind = 'quotation' then nullif(p_payload ->> 'dueDate', '')::date
                    else coalesce(nullif(p_payload ->> 'dueDate', '')::date,
                                  coalesce(nullif(p_payload ->> 'docDate', '')::date, doc_date) + v_terms) end,
    price_includes_tax = coalesce((p_payload ->> 'priceIncludesTax')::boolean, false),
    supplier_reference = nullif(trim(p_payload ->> 'supplierReference'), ''),
    notes = nullif(trim(p_payload ->> 'notes'), ''),
    terms = nullif(trim(p_payload ->> 'terms'), '')
  where id = v_inv.id
  returning * into v_inv;

  -- returns may only list lines of their original document
  if v_kind in ('credit_note', 'debit_note') and exists (
    select 1 from jsonb_array_elements(p_payload -> 'lines') l
    where not exists (select 1 from public.invoice_lines ol
                      where ol.id = nullif(l ->> 'originalLineId', '')::uuid and ol.invoice_id = v_inv.original_invoice_id)
  ) then
    raise exception 'Return lines must come from the original document' using errcode = '22023';
  end if;

  delete from public.invoice_lines where invoice_id = v_inv.id;
  select * into v_ctx from public.invoice_tax_context(v_inv);
  for v_line in select * from jsonb_array_elements(p_payload -> 'lines') loop
    v_n := v_n + 1;
    perform public.write_invoice_line(v_inv, v_n, v_line, v_ctx.tax_date, v_ctx.buyer);
  end loop;
  perform public.refresh_invoice_totals(v_inv.id);

  select * into v_inv from public.invoices where id = v_inv.id;
  return v_inv;
end;
$$;

-- ---------------------------------------------------------------- post
create or replace function public.post_invoice(p_invoice_id uuid)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_party public.parties;
  v_ctx record;
  v_line record;
  v_lines jsonb;
  v_number text;
  v_mv public.stock_movements;
  v_type public.stock_movement_type;
  v_cost numeric;
  v_max int;
  v_month_count int;
  v_over record;
begin
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then raise exception 'Document not found' using errcode = 'P0002'; end if;
  perform public.assert_invoice_role(v_inv.organization_id, v_inv.kind);
  if v_inv.status <> 'draft' then raise exception 'This document is already posted' using errcode = '22023'; end if;
  if not exists (select 1 from public.invoice_lines where invoice_id = v_inv.id) then
    raise exception 'Add at least one line' using errcode = '22023';
  end if;
  if v_inv.kind <> 'quotation' and v_inv.warehouse_id is null then
    raise exception 'Choose a warehouse' using errcode = '22023';
  end if;
  -- (Phase 7: closed accounting periods are checked here.)

  -- plan limit: posted sales invoices per calendar month
  if v_inv.kind = 'sale' then
    select p.max_invoices_per_month into v_max
    from public.organizations o join public.plans p on p.id = o.plan_id where o.id = v_inv.organization_id;
    select count(*) into v_month_count from public.invoices
    where organization_id = v_inv.organization_id and kind = 'sale' and number is not null
      and date_trunc('month', doc_date) = date_trunc('month', v_inv.doc_date);
    if v_month_count >= v_max then
      raise exception 'Your plan allows % sales invoices per month', v_max using errcode = 'P0011';
    end if;
  end if;

  -- returns: never more than what remains on the original lines
  if v_inv.kind in ('credit_note', 'debit_note') then
    select l.line_no, ol.qty as orig, coalesce(prev.q, 0) as prev, l.qty
    into v_over
    from public.invoice_lines l
    join public.invoice_lines ol on ol.id = l.original_line_id
    left join lateral (
      select sum(rl.qty * rl.unit_factor / ol.unit_factor) q
      from public.invoice_lines rl join public.invoices r on r.id = rl.invoice_id
      where rl.original_line_id = ol.id and r.status <> 'draft' and r.id <> v_inv.id
    ) prev on true
    where l.invoice_id = v_inv.id
      and coalesce(prev.q, 0) + l.qty * l.unit_factor / ol.unit_factor > ol.qty
    limit 1;
    if found then
      raise exception 'Line %: only % can still be returned', v_over.line_no, greatest(v_over.orig - v_over.prev, 0) using errcode = '22023';
    end if;
  end if;

  perform set_config('erp.posting', 'on', true);

  -- 1) recompute lines with the rules in force for the document (authoritative)
  select * into v_ctx from public.invoice_tax_context(v_inv);
  select jsonb_agg(jsonb_build_object(
    'productId', product_id, 'unitId', unit_id, 'qty', qty, 'rate', rate, 'discount', discount,
    'description', description, 'originalLineId', original_line_id) order by line_no)
  into v_lines from public.invoice_lines where invoice_id = v_inv.id;
  delete from public.invoice_lines where invoice_id = v_inv.id;
  for v_line in select value as l, ordinality as n from jsonb_array_elements(v_lines) with ordinality loop
    perform public.write_invoice_line(v_inv, v_line.n::int, v_line.l, v_ctx.tax_date, v_ctx.buyer);
  end loop;
  perform public.refresh_invoice_totals(v_inv.id);

  -- 2) freeze party, assign number
  select * into v_party from public.parties where id = v_inv.party_id;
  v_number := public.next_document_number(v_inv.organization_id, public.invoice_doc_type(v_inv.kind), v_inv.doc_date);
  update public.invoices set
    status = 'posted',
    number = v_number,
    fiscal_year = public.fiscal_year_of(v_inv.doc_date, (select fiscal_year_start_month from public.organizations where id = v_inv.organization_id)),
    buyer_status = v_ctx.buyer,
    party_snapshot = jsonb_build_object(
      'name', v_party.name, 'legalName', v_party.legal_name, 'code', v_party.code, 'taxStatus', v_party.tax_status,
      'ntn', v_party.ntn, 'strn', v_party.strn, 'cnic', v_party.cnic, 'phone', v_party.phone, 'email', v_party.email,
      'address', v_party.address),
    posted_at = now(),
    posted_by = auth.uid()
  where id = v_inv.id
  returning * into v_inv;

  -- 3) stock (quotations move nothing; services are skipped)
  if v_inv.kind <> 'quotation' then
    v_type := case v_inv.kind when 'sale' then 'sale' when 'purchase' then 'purchase'
                              when 'credit_note' then 'sale_return' else 'purchase_return' end;
    for v_line in
      select l.* from public.invoice_lines l join public.products p on p.id = l.product_id
      where l.invoice_id = v_inv.id and p.track_inventory order by l.line_no
    loop
      v_cost := case
        when v_inv.kind = 'purchase' then round(v_line.value / nullif(v_line.qty_base, 0), 6)
        when v_inv.kind = 'credit_note' then (select ol.unit_cost from public.invoice_lines ol where ol.id = v_line.original_line_id)
        else null end;
      insert into public.stock_movements (
        organization_id, product_id, warehouse_id, movement_type, qty, unit_cost, movement_date, reason, reference_type, reference_id
      ) values (
        v_inv.organization_id, v_line.product_id, v_inv.warehouse_id, v_type,
        case when v_type in ('sale', 'purchase_return') then -v_line.qty_base else v_line.qty_base end,
        v_cost, v_inv.doc_date, v_number, 'invoice', v_inv.id
      ) returning * into v_mv;
      update public.invoice_lines set unit_cost = v_mv.unit_cost where id = v_line.id;
    end loop;
  end if;

  -- 4) a posted return reduces what is owed on the original
  if v_inv.kind in ('credit_note', 'debit_note') then
    update public.invoices set credited_total = credited_total + v_inv.grand_total where id = v_inv.original_invoice_id;
    -- fully returned → the original is cancelled
    update public.invoices o set status = 'cancelled', cancelled_at = coalesce(o.cancelled_at, now()), cancelled_by = coalesce(o.cancelled_by, auth.uid())
    where o.id = v_inv.original_invoice_id
      and not exists (
        select 1 from public.invoice_lines ol
        where ol.invoice_id = o.id
          and ol.qty > coalesce((select sum(rl.qty * rl.unit_factor / ol.unit_factor) from public.invoice_lines rl
                                 join public.invoices r on r.id = rl.invoice_id
                                 where rl.original_line_id = ol.id and r.status <> 'draft'), 0)
      );
  end if;

  perform set_config('erp.posting', 'off', true);
  select * into v_inv from public.invoices where id = v_inv.id;
  return v_inv;
end;
$$;

-- ---------------------------------------------------------------- returns
-- Creates a DRAFT credit note (sale) / debit note (purchase) for the remaining
-- quantities (or the given ones: [{ originalLineId, qty }]).
create or replace function public.create_return_note(p_invoice_id uuid, p_lines jsonb default null, p_reason text default null)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orig public.invoices;
  v_note public.invoices;
  v_kind public.invoice_kind;
  v_ctx record;
  v_l record;
  v_n int := 0;
  v_qty numeric;
begin
  select * into v_orig from public.invoices where id = p_invoice_id;
  if not found then raise exception 'Document not found' using errcode = 'P0002'; end if;
  if v_orig.kind not in ('sale', 'purchase') then
    raise exception 'Only sales and purchase invoices can be returned' using errcode = '22023';
  end if;
  if v_orig.status in ('draft', 'cancelled') then
    raise exception 'Only posted invoices can be returned' using errcode = '22023';
  end if;
  v_kind := case v_orig.kind when 'sale' then 'credit_note' else 'debit_note' end;
  perform public.assert_invoice_role(v_orig.organization_id, v_kind);

  insert into public.invoices (organization_id, kind, party_id, warehouse_id, doc_date, price_includes_tax, original_invoice_id, notes)
  values (v_orig.organization_id, v_kind, v_orig.party_id, v_orig.warehouse_id,
    greatest(public.org_today(v_orig.organization_id), v_orig.doc_date), v_orig.price_includes_tax, v_orig.id,
          nullif(trim(p_reason), ''))
  returning * into v_note;

  select * into v_ctx from public.invoice_tax_context(v_note);
  for v_l in
    select ol.*, ol.qty - coalesce((select sum(rl.qty * rl.unit_factor / ol.unit_factor) from public.invoice_lines rl
                                    join public.invoices r on r.id = rl.invoice_id
                                    where rl.original_line_id = ol.id and r.status <> 'draft'), 0) as remaining
    from public.invoice_lines ol where ol.invoice_id = v_orig.id order by ol.line_no
  loop
    v_qty := case when p_lines is null then v_l.remaining
                  else (select (x ->> 'qty')::numeric from jsonb_array_elements(p_lines) x
                        where (x ->> 'originalLineId')::uuid = v_l.id) end;
    continue when v_qty is null or v_qty <= 0;
    if v_qty > v_l.remaining then
      raise exception 'Line %: only % can still be returned', v_l.line_no, v_l.remaining using errcode = '22023';
    end if;
    v_n := v_n + 1;
    perform public.write_invoice_line(v_note, v_n, jsonb_build_object(
      'productId', v_l.product_id, 'unitId', v_l.unit_id, 'qty', v_qty, 'rate', v_l.rate,
      'discount', round(v_l.discount * v_qty / v_l.qty, 2), 'description', v_l.description, 'originalLineId', v_l.id
    ), v_ctx.tax_date, v_ctx.buyer);
  end loop;
  if v_n = 0 then raise exception 'Nothing left to return on this invoice' using errcode = '22023'; end if;
  perform public.refresh_invoice_totals(v_note.id);
  select * into v_note from public.invoices where id = v_note.id;
  return v_note;
end;
$$;

-- Cancel: drafts are deleted; quotations are marked cancelled; posted invoices
-- get a full credit/debit note for everything not yet returned (posted now).
create or replace function public.cancel_invoice(p_invoice_id uuid, p_reason text)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_note public.invoices;
begin
  select * into v_inv from public.invoices where id = p_invoice_id;
  if not found then raise exception 'Document not found' using errcode = 'P0002'; end if;
  perform public.assert_invoice_role(v_inv.organization_id, v_inv.kind);
  if nullif(trim(p_reason), '') is null then raise exception 'Enter a reason' using errcode = '22023'; end if;

  if v_inv.status = 'draft' then
    raise exception 'Delete the draft instead' using errcode = '22023';
  elsif v_inv.status in ('cancelled', 'converted') then
    raise exception 'This document is already %', v_inv.status using errcode = '22023';
  elsif v_inv.kind = 'quotation' then
    update public.invoices set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
    where id = v_inv.id returning * into v_inv;
    return v_inv;
  elsif v_inv.kind in ('credit_note', 'debit_note') then
    raise exception 'Posted returns cannot be cancelled; issue a new invoice instead' using errcode = '22023';
  end if;

  v_note := public.create_return_note(v_inv.id, null, 'Cancellation: ' || trim(p_reason));
  perform public.post_invoice(v_note.id);
  update public.invoices set cancel_reason = trim(p_reason), cancelled_at = coalesce(cancelled_at, now()), cancelled_by = coalesce(cancelled_by, auth.uid()),
    status = 'cancelled'
  where id = v_inv.id returning * into v_inv;
  return v_inv;
end;
$$;

-- Quotation → draft sales invoice (prices and lines copied; taxes recomputed).
create or replace function public.convert_quotation(p_quotation_id uuid)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q public.invoices;
  v_inv public.invoices;
  v_lines jsonb;
begin
  select * into v_q from public.invoices where id = p_quotation_id for update;
  if not found or v_q.kind <> 'quotation' then raise exception 'Quotation not found' using errcode = 'P0002'; end if;
  perform public.assert_invoice_role(v_q.organization_id, 'sale');
  if v_q.status in ('cancelled', 'converted') then
    raise exception 'This quotation is %', v_q.status using errcode = '22023';
  end if;
  select jsonb_agg(jsonb_build_object('productId', product_id, 'unitId', unit_id, 'qty', qty, 'rate', rate,
                                      'discount', discount, 'description', description) order by line_no)
  into v_lines from public.invoice_lines where invoice_id = v_q.id;

  v_inv := public.save_invoice(jsonb_build_object(
    'organizationId', v_q.organization_id, 'kind', 'sale', 'partyId', v_q.party_id, 'warehouseId', v_q.warehouse_id,
    'docDate', greatest(public.org_today(v_q.organization_id), v_q.doc_date), 'priceIncludesTax', v_q.price_includes_tax, 'notes', v_q.notes, 'terms', v_q.terms,
    'lines', v_lines));
  update public.invoices set converted_from_id = v_q.id where id = v_inv.id returning * into v_inv;
  perform set_config('erp.posting', 'on', true);
  update public.invoices set status = 'converted' where id = v_q.id;
  perform set_config('erp.posting', 'off', true);
  return v_inv;
end;
$$;

create or replace function public.delete_invoice_draft(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
begin
  select * into v_inv from public.invoices where id = p_invoice_id;
  if not found then raise exception 'Document not found' using errcode = 'P0002'; end if;
  perform public.assert_invoice_role(v_inv.organization_id, v_inv.kind);
  if v_inv.status <> 'draft' then raise exception 'Only drafts can be deleted' using errcode = '42501'; end if;
  delete from public.invoices where id = v_inv.id;
end;
$$;

-- Live taxes for the editor: resolved rules as TaxSpec JSON for computeTaxLine().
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
      'ruleQtyFactor', rule_qty_factor, 'isExempt', is_exempt) order by sort_order, code)
    from public.resolve_tax_rules(p_org_id, p_product_id, coalesce(v_buyer, 'registered'), public.invoice_tax_side(p_kind), p_date)
  ), '[]'::jsonb);
end;
$$;

-- Outstanding receivable/payable for a party (credit-limit warning; full ledger in 4B).
create or replace function public.party_outstanding(p_party_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_org_member(p.organization_id) then
    (case when p.opening_balance_direction = 'receivable' then p.opening_balance else -p.opening_balance end)
    + coalesce((select sum(case when i.kind = 'sale' then i.balance else -i.balance end)
                from public.invoices i
                where i.party_id = p.id and i.kind in ('sale', 'purchase') and i.status in ('posted', 'partially_paid')), 0)
  end
  from public.parties p where p.id = p_party_id;
$$;

-- ---------------------------------------------------------------- list view
create view public.invoice_list
with (security_invoker = true) as
select
  i.id, i.organization_id, i.kind, i.status, i.number, i.doc_date, i.due_date, i.party_id,
  coalesce(i.party_snapshot ->> 'name', p.name) as party_name, p.code::text as party_code,
  i.warehouse_id, i.supplier_reference, i.original_invoice_id, o.number as original_number,
  i.value_total, i.tax_total, i.withheld_total, i.grand_total, i.amount_paid, i.credited_total, i.balance,
  (select count(*) from public.invoice_lines l where l.invoice_id = i.id)::int as line_count,
  i.posted_at, i.created_at, i.updated_at,
  (i.due_date is not null and i.due_date < public.org_today(i.organization_id) and i.balance > 0 and i.status in ('posted', 'partially_paid')) as is_overdue
from public.invoices i
join public.parties p on p.id = i.party_id
left join public.invoices o on o.id = i.original_invoice_id;
revoke all on public.invoice_list from anon;
grant select on public.invoice_list to authenticated;

-- ---------------------------------------------------------------- grants
revoke all on function public.save_invoice(jsonb) from public, anon;
revoke all on function public.post_invoice(uuid) from public, anon;
revoke all on function public.create_return_note(uuid, jsonb, text) from public, anon;
revoke all on function public.cancel_invoice(uuid, text) from public, anon;
revoke all on function public.convert_quotation(uuid) from public, anon;
revoke all on function public.delete_invoice_draft(uuid) from public, anon;
revoke all on function public.invoice_line_tax_specs(uuid, uuid, uuid, public.invoice_kind, date) from public, anon;
revoke all on function public.party_outstanding(uuid) from public, anon;
revoke all on function public.assert_invoice_role(uuid, public.invoice_kind) from public, anon, authenticated;
grant execute on function public.save_invoice(jsonb) to authenticated;
grant execute on function public.post_invoice(uuid) to authenticated;
grant execute on function public.create_return_note(uuid, jsonb, text) to authenticated;
grant execute on function public.cancel_invoice(uuid, text) to authenticated;
grant execute on function public.convert_quotation(uuid) to authenticated;
grant execute on function public.delete_invoice_draft(uuid) to authenticated;
grant execute on function public.invoice_line_tax_specs(uuid, uuid, uuid, public.invoice_kind, date) to authenticated;
grant execute on function public.party_outstanding(uuid) to authenticated;
