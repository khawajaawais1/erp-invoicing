-- Advance income tax a supplier collects: 0.5% of the value including sales tax (tax_types.on_gross).
begin;
select plan(6);

select tests.create_user('gross-own@a.test') as own \gset
select tests.create_org(:'own', 'gross-org') as org \gset
select id as lt from public.units where organization_id = :'org' and code = 'kg' \gset
select id as wh from public.warehouses where organization_id = :'org' and is_default \gset
select tests.authenticate_as(:'own');
insert into public.parties (organization_id, name, is_supplier, is_customer, tax_status, ntn)
  values (:'org', 'Attock', true, true, 'registered', '7654321-0') returning id as sup \gset
insert into public.products (organization_id, sku, name, base_unit_id) values (:'org', 'SOLV', 'Solvent oil', :'lt') returning id as solv \gset

select throws_ok(format($$insert into public.tax_types (organization_id, code, name, kind, treatment, applies_to, on_gross)
  values (%L, 'BAD', 'Bad', 'per_unit', 'added', 'purchases', true)$$, :'org'), '23514', null,
  'only a percentage tax can be charged on the gross value');

insert into public.tax_types (organization_id, code, name, kind, treatment, applies_to, sort_order, on_gross)
  values (:'org', 'AIT', 'Advance Income Tax', 'percentage', 'added', 'purchases', 20, true) returning id as ait \gset
insert into public.tax_rules (organization_id, tax_type_id, rate, product_id, effective_from)
  values (:'org', :'ait', 0.5, :'solv', '2020-01-01');

select (public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'purchase', 'partyId', :'sup', 'warehouseId', :'wh',
  'supplierReference', 'APL-1',
  'lines', jsonb_build_array(jsonb_build_object('productId', :'solv', 'unitId', :'lt', 'qty', 1, 'rate', 4928793.12))))).id as pur \gset

select results_eq(format($$select t.code::text, t.base, t.amount from public.invoice_line_taxes t
  where t.invoice_id = %L order by t.sort_order$$, :'pur'),
  $$values ('ST'::text, 4928793.12::numeric, 887182.76::numeric), ('AIT', 5815975.88, 29079.88)$$,
  'sales tax on the value, advance tax 0.5% on value + sales tax');
select is((select grand_total from public.invoices where id = :'pur'), 5845055.76::numeric, 'the total is the supplier''s indenting price');
select is((public.invoice_line_tax_specs(:'org', :'solv', :'sup', 'purchase', current_date) -> 1 ->> 'onGross')::boolean, true,
  'the editor gets the on-gross flag');

select (public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'sale', 'partyId', :'sup', 'warehouseId', :'wh',
  'lines', jsonb_build_array(jsonb_build_object('productId', :'solv', 'unitId', :'lt', 'qty', 1, 'rate', 100))))).id as sale \gset
select is((select count(*)::int from public.invoice_line_taxes where invoice_id = :'sale' and code = 'AIT'), 0,
  'a purchases-only tax is not charged on sales');
select is((select sum(amount) from public.invoice_line_taxes where invoice_id = :'sale'), 18.00::numeric, 'sales keep plain sales tax');

select * from finish();
rollback;
