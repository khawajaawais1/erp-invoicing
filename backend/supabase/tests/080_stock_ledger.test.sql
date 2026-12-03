-- Stock ledger: opening, adjustments, transfers, negative stock, WAC, immutability.
begin;
select plan(18);

select tests.create_user('st-inv@a.test') as inv \gset
select tests.create_user('st-sales@a.test') as sales \gset
select tests.create_user('st-b@b.test') as bob \gset
select tests.create_org(:'inv', 'st-org') as org \gset
select tests.create_org(:'bob', 'st-org-b') as org_b \gset
select tests.add_member(:'org', :'sales', 'sales');
select id as l from public.units where organization_id = :'org' and code = 'L' \gset
select id as drum from public.units where organization_id = :'org' and code = 'drum' \gset
select id as main from public.warehouses where organization_id = :'org' and is_default \gset

select tests.authenticate_as(:'inv');
insert into public.warehouses (organization_id, code, name) values (:'org', 'YARD', 'Yard') returning id as yard \gset
insert into public.products (organization_id, sku, name, base_unit_id, purchase_rate) values (:'org', 'TOL', 'Toluene', :'l', 300) returning id as tol \gset
insert into public.product_units (organization_id, product_id, unit_id, factor) values (:'org', :'tol', :'drum', 200);

-- 5 drums at 60,000 per drum = 1,000 L at 300/L
select lives_ok(format('select public.record_opening_stock(%L, %L, %L, 5, %L, 60000)', :'org', :'tol', :'main', :'drum'),
  'opening stock in drums');
select is((select qty from public.stock_levels where product_id = :'tol' and warehouse_id = :'main'), 1000.000000::numeric,
  'drums are converted to liters');
select is((select avg_cost from public.product_costs where product_id = :'tol'), 300.000000::numeric, 'cost stored per liter');

-- +1,000 L at 320 → average 310 (parity with packages/shared weightedAverageCost)
select lives_ok(format($$select public.adjust_stock(%L, %L, %L, 1000, %L, 'Found in count', 320)$$, :'org', :'tol', :'main', :'l'),
  'positive adjustment with cost');
select is((select avg_cost from public.product_costs where product_id = :'tol'), 310.000000::numeric, 'weighted average = 310');
select is(public.weighted_average_cost(1000, 300, 1000, 320), 310.000000::numeric, 'WAC function parity case 1');
select is(public.weighted_average_cost(0, 0, 50, 12.345678), 12.345678::numeric, 'WAC with empty stock takes the inflow cost');
select is(public.weighted_average_cost(3, 10, 7, 20), 17.000000::numeric, 'WAC function parity case 2');

-- Outflow is valued at the average and does not change it
select lives_ok(format($$select public.adjust_stock(%L, %L, %L, -100, %L, 'Spillage')$$, :'org', :'tol', :'main', :'l'),
  'negative adjustment');
select is((select unit_cost from public.stock_movement_list where product_id = :'tol' and qty = -100), 310.000000::numeric,
  'outflow is costed at the weighted average');

-- Transfer 1 drum to the yard
select lives_ok(format($$select public.transfer_stock(%L, %L, %L, %L, 1, %L)$$, :'org', :'tol', :'main', :'yard', :'drum'),
  'transfer between warehouses');
select results_eq(format('select warehouse_id, qty from public.stock_levels where product_id = %L order by qty', :'tol'),
  format($$values (%L::uuid, 200.000000::numeric), (%L::uuid, 1700.000000::numeric)$$, :'yard', :'main'),
  'levels per warehouse after transfer');
select is((select qty_on_hand from public.product_costs where product_id = :'tol'), 1900.000000::numeric,
  'total on hand = sum of movements');

select throws_ok(format($$select public.adjust_stock(%L, %L, %L, -500, %L, 'Too much')$$, :'org', :'tol', :'yard', :'l'),
  'P0013', null, 'negative stock is blocked by default');

select throws_ok(format($$update public.stock_movements set qty = 1 where product_id = %L$$, :'tol'), '42501', null,
  'movements cannot be edited');
select throws_ok(format($$insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty) values (%L, %L, %L, 'adjustment', 5)$$,
  :'org', :'tol', :'main'), '42501', null, 'movements cannot be inserted directly');

select tests.authenticate_as(:'sales');
select throws_ok(format($$select public.adjust_stock(%L, %L, %L, 1, %L, 'x')$$, :'org', :'tol', :'main', :'l'), '42501', null,
  'sales cannot adjust stock');

select tests.authenticate_as(:'bob');
select is((select count(*)::int from public.stock_movement_list where organization_id = :'org'), 0,
  'other tenants see none of the ledger through the views');

select * from finish();
rollback;
