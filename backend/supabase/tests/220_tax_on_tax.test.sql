-- FED charged on two products only; sales tax on value + FED (tax_types.in_base).
begin;
select plan(6);

select tests.create_user('fed-own@a.test') as own \gset
select tests.create_org(:'own', 'fed-org') as org \gset
select id as kg from public.units where organization_id = :'org' and code = 'kg' \gset
select id as wh from public.warehouses where organization_id = :'org' and is_default \gset
select tests.authenticate_as(:'own');
insert into public.parties (organization_id, name, is_customer, tax_status, ntn)
  values (:'org', 'Registered buyer', true, 'registered', '1234567-8') returning id as cust \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate) values (:'org', 'FEDP', 'Excisable', :'kg', 100) returning id as fedp \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate) values (:'org', 'NORM', 'Normal', :'kg', 100) returning id as norm \gset
select public.record_opening_stock(:'org', :'fedp', :'wh', 100, :'kg', 50);
select public.record_opening_stock(:'org', :'norm', :'wh', 100, :'kg', 50);

insert into public.tax_types (organization_id, code, name, kind, treatment, applies_to, sort_order, in_base)
  values (:'org', 'FED', 'Federal Excise Duty', 'percentage', 'added', 'sales', 5, true) returning id as fed \gset
insert into public.tax_rules (organization_id, tax_type_id, rate, product_id, effective_from)
  values (:'org', :'fed', 17, :'fedp', '2020-01-01');

select (public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'sale', 'partyId', :'cust', 'warehouseId', :'wh',
  'lines', jsonb_build_array(jsonb_build_object('productId', :'fedp', 'unitId', :'kg', 'qty', 10, 'rate', 100),
                             jsonb_build_object('productId', :'norm', 'unitId', :'kg', 'qty', 10, 'rate', 100))))).id as inv \gset

select results_eq(format($$select t.code::text, t.base, t.amount from public.invoice_line_taxes t
  join public.invoice_lines l on l.id = t.line_id where l.invoice_id = %L and l.line_no = 1 order by t.code$$, :'inv'),
  $$values ('FED'::text, 1000.00::numeric, 170.00::numeric), ('ST', 1170.00, 210.60)$$,
  'FED 17% on the value, sales tax 18% on value + FED');
select results_eq(format($$select t.code::text, t.base, t.amount from public.invoice_line_taxes t
  join public.invoice_lines l on l.id = t.line_id where l.invoice_id = %L and l.line_no = 2 order by t.code$$, :'inv'),
  $$values ('ST'::text, 1000.00::numeric, 180.00::numeric)$$, 'products without a FED rule get no FED');
select is((select grand_total from public.invoices where id = :'inv'), 2560.60::numeric, 'invoice total includes FED and the compounded sales tax');
select is((public.invoice_line_tax_specs(:'org', :'fedp', :'cust', 'sale', current_date) -> 0 ->> 'inBase')::boolean, true,
  'the editor gets the in-base flag');
select is((public.preview_line_tax(:'org', :'fedp', :'kg', 10, 100) -> 'totalAdded')::numeric, 380.60::numeric,
  'the tax calculator compounds too');
select is((select count(*)::int from public.invoice_line_taxes t join public.tax_types tt on tt.code = t.code and tt.organization_id = t.organization_id
  where t.invoice_id = :'inv' and tt.code = 'FED'), 1, 'FED is recorded as its own tax line (reported to FBR as FED)');

select * from finish();
rollback;
