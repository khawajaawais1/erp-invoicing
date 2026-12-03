-- Operations role (inventory ∪ sales, sees cost; no payments/tax/closing/members) and
-- cost hidden from sales & viewer in the database itself.
begin;
select plan(26);

select tests.create_user('op-owner@a.test') as owner \gset
select tests.create_user('op-ops@a.test') as ops \gset
select tests.create_user('op-sales@a.test') as sales \gset
select tests.create_user('op-view@a.test') as viewer \gset
select tests.create_org(:'owner', 'op-org') as org \gset
select tests.add_member(:'org', :'ops', 'operations');
select tests.add_member(:'org', :'sales', 'sales');
select tests.add_member(:'org', :'viewer', 'viewer');
select id as l from public.units where organization_id = :'org' and code = 'L' \gset
select id as wh from public.warehouses where organization_id = :'org' and is_default \gset
insert into public.parties (organization_id, name, is_customer) values (:'org', 'Buyer', true) returning id as cust \gset
insert into public.parties (organization_id, name, is_supplier) values (:'org', 'Supplier', true) returning id as sup \gset

-- ---------------------------------------------------------------- operations can
select tests.authenticate_as(:'ops');
select lives_ok(format($$insert into public.products (organization_id, sku, name, base_unit_id, sale_rate) values (%L, 'OPS', 'Ops solvent', %L, 400)$$,
  :'org', :'l'), 'operations adds products');
select id as p from public.products where organization_id = :'org' and sku = 'OPS' \gset
select lives_ok(format('select public.record_opening_stock(%L, %L, %L, 100, %L, 250)', :'org', :'p', :'wh', :'l'),
  'operations records stock');
select (public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'purchase', 'partyId', :'sup', 'warehouseId', :'wh',
  'supplierReference', 'S-1', 'lines', jsonb_build_array(jsonb_build_object('productId', :'p', 'unitId', :'l', 'qty', 100, 'rate', 350))))).id as pur \gset
select lives_ok(format('select public.post_invoice(%L)', :'pur'), 'operations posts purchases');
select (public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'sale', 'partyId', :'cust', 'warehouseId', :'wh',
  'lines', jsonb_build_array(jsonb_build_object('productId', :'p', 'unitId', :'l', 'qty', 10, 'rate', 500))))).id as sale \gset
select lives_ok(format('select public.post_invoice(%L)', :'sale'), 'operations posts sales invoices');
select is((select avg_cost from public.product_list where id = :'p'), 300.000000::numeric, 'operations sees average cost');
select is((select count(*)::int from public.invoices where organization_id = :'org' and kind = 'purchase'), 1,
  'operations sees purchases');

-- ---------------------------------------------------------------- operations cannot
select throws_ok(format($$select public.record_payment(jsonb_build_object('organizationId', %L, 'direction', 'receipt', 'partyId', %L, 'amount', 10))$$,
  :'org', :'cust'), '42501', null, 'operations cannot record payments');
select throws_ok(format($$select public.close_period(%L, '2026-01-01')$$, :'org'), '42501', null, 'operations cannot close months');
select throws_ok(format($$select public.create_invitation(%L, 'x@op.test', 'sales')$$, :'org'), '42501', null,
  'operations cannot invite users');
select is((select public.has_org_role(:'org', '{accountant}')), false, 'operations is not an accountant (tax rules, payments)');
update public.organizations set name = 'Hacked' where id = :'org';
select isnt((select name from public.organizations where id = :'org'), 'Hacked', 'operations cannot change company settings');

-- ---------------------------------------------------------------- sales: cost blocked
select tests.authenticate_as(:'sales');
select is((select count(*)::int from public.product_costs where organization_id = :'org'), 0, 'sales cannot read average costs');
select results_eq(format('select qty_on_hand, avg_cost, stock_value from public.product_list where id = %L', :'p'),
  $$values (190.000000::numeric, null::numeric, null::numeric)$$, 'sales sees stock quantities but not cost or value');
select is((select count(*)::int from public.stock_overview where product_id = :'p' and avg_cost is null and value is null), 1,
  'stock overview hides cost from sales');
select is((select count(*)::int from public.stock_movement_list where product_id = :'p' and unit_cost is null), 3,
  'movement history without cost for sales');
select throws_ok(format('select unit_cost from public.stock_movements where product_id = %L', :'p'), '42501', null,
  'the ledger cost column is not readable at all');
select throws_ok(format('select unit_cost from public.invoice_lines where invoice_id = %L', :'sale'), '42501', null,
  'cost of goods on invoice lines is not readable');
select is((select count(*)::int from public.stock_movement_costs), 0, 'movement cost table is empty for sales');
select is((select count(*)::int from public.invoices where id = :'pur'), 0, 'sales cannot see purchase invoices');
select is((select count(*)::int from public.invoice_lines where invoice_id = :'pur'), 0, '… nor their lines');
select is((select count(*)::int from public.invoice_line_taxes where invoice_id = :'pur'), 0, '… nor their taxes');
select is((select count(*)::int from public.invoices where id = :'sale'), 1, 'sales still sees sales invoices');
select is((select count(*)::int from public.invoice_lines where invoice_id = :'sale'), 1, '… and their lines');

select tests.authenticate_as(:'viewer');
select is((select count(*)::int from public.invoices where id = :'pur'), 0, 'viewers cannot see purchase invoices');
select is((select avg_cost from public.product_list where id = :'p'), null, 'viewers do not see cost');

select tests.authenticate_as(:'owner');
select is((select unit_cost from public.stock_movement_list where reference_id = :'sale'), 300.000000::numeric,
  'owners see movement cost');

select * from finish();
rollback;
