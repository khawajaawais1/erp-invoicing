-- Manufacturing: recipes (versions, loops), production orders, costing, reversal,
-- reports, roles, tenant isolation and closed months.
begin;
select plan(42);

select tests.create_user('mf-own@a.test') as own \gset
select tests.create_user('mf-sales@a.test') as sales \gset
select tests.create_user('mf-b@b.test') as bob \gset
select tests.create_org(:'own', 'mf-org') as org \gset
select tests.create_org(:'bob', 'mf-org-b') as org_b \gset
select tests.add_member(:'org', :'sales', 'sales');
select id as kg from public.units where organization_id = :'org' and code = 'kg' \gset
select id as pcs from public.units where organization_id = :'org' and code = 'pcs' \gset
select id as main from public.warehouses where organization_id = :'org' and is_default \gset

select tests.authenticate_as(:'own');
insert into public.products (organization_id, sku, name, base_unit_id) values (:'org', 'MA', 'Material A', :'kg') returning id as a \gset
insert into public.products (organization_id, sku, name, base_unit_id) values (:'org', 'MB', 'Material B', :'kg') returning id as b \gset
insert into public.products (organization_id, sku, name, base_unit_id) values (:'org', 'BAG', 'Packing bag', :'pcs') returning id as bag \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate) values (:'org', 'MIX', 'Mixed pack', :'pcs', 150) returning id as mix \gset
insert into public.products (organization_id, sku, name, base_unit_id, track_inventory) values (:'org', 'SVC', 'Service', :'pcs', false) returning id as svc \gset
select public.record_opening_stock(:'org', :'a', :'main', 100, :'kg', 200);
select public.record_opening_stock(:'org', :'b', :'main', 50, :'kg', 400);
select public.record_opening_stock(:'org', :'bag', :'main', 100, :'pcs', 10);

-- ---------------------------------------------------------------- shared parity
select is(public.recipe_scaled_qty(2, 10, 20, 5), 4.200000::numeric, 'scaling parity: 2 per 10, make 20, 5% wastage');
select is(public.recipe_scaled_qty(1, 3, 1, 0), 0.333333::numeric, 'scaling parity: rounds to 6 decimals');
select is(public.recipe_scaled_qty(2.5, 4, 10, 12.5), 7.031250::numeric, 'scaling parity: fractional wastage');

-- ---------------------------------------------------------------- recipes
-- 10 packs = 2 kg A (+5% wastage) + 1 kg B + 10 bags
select lives_ok(format($$select public.save_recipe(jsonb_build_object(
  'organizationId', %L, 'productId', %L, 'outputQty', 10, 'outputUnitId', %L, 'lines', jsonb_build_array(
    jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 2, 'wastagePct', 5),
    jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 1),
    jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 10))))$$,
  :'org', :'mix', :'pcs', :'a', :'kg', :'b', :'kg', :'bag', :'pcs'), 'owner saves a recipe');
select id as r1 from public.recipes where product_id = :'mix' and is_active \gset
select is((select version from public.recipes where id = :'r1'), 1, 'first recipe is version 1');

select throws_ok(format($$select public.save_recipe(jsonb_build_object('organizationId', %L, 'productId', %L, 'outputQty', 1,
  'outputUnitId', %L, 'lines', jsonb_build_array(jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 1))))$$,
  :'org', :'mix', :'pcs', :'mix', :'pcs'), '22023', null, 'a product cannot be made from itself');
select throws_ok(format($$select public.save_recipe(jsonb_build_object('organizationId', %L, 'productId', %L, 'outputQty', 1,
  'outputUnitId', %L, 'lines', jsonb_build_array(jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 1))))$$,
  :'org', :'a', :'kg', :'mix', :'pcs'), '22023', '"Mixed pack" is itself made using "Material A", so it cannot be a material here',
  'loops are refused (A cannot be made from a pack that contains A)');
select throws_ok(format($$select public.save_recipe(jsonb_build_object('organizationId', %L, 'productId', %L, 'outputQty', 1,
  'outputUnitId', %L, 'lines', jsonb_build_array(jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 1),
  jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 2))))$$,
  :'org', :'mix', :'pcs', :'a', :'kg', :'a', :'kg'), '22023', null, 'a material can appear only once');
select throws_ok(format($$select public.save_recipe(jsonb_build_object('organizationId', %L, 'productId', %L, 'outputQty', 1,
  'outputUnitId', %L, 'lines', jsonb_build_array(jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 1))))$$,
  :'org', :'mix', :'pcs', :'svc', :'pcs'), '22023', null, 'services (no stock) cannot be materials');
select is((select count(*)::int from public.recipes where product_id = :'mix'), 1, 'failed saves leave no recipe behind');

-- ---------------------------------------------------------------- production order
select lives_ok(format($$select public.save_production_order(jsonb_build_object('organizationId', %L, 'recipeId', %L,
  'warehouseId', %L, 'docDate', current_date, 'outputQty', 20, 'outputUnitId', %L,
  'costs', jsonb_build_array(jsonb_build_object('description', 'Labour', 'amount', '100'),
                             jsonb_build_object('description', 'Electricity', 'amount', '60'))))$$,
  :'org', :'r1', :'main', :'pcs'), 'draft order for 20 packs');
select id as o1 from public.production_orders where recipe_id = :'r1' \gset
select results_eq(format('select product_id, planned_qty, qty, qty_base from public.production_order_lines where order_id = %L order by line_no', :'o1'),
  format($$values (%L::uuid, 4.200000::numeric, 4.200000::numeric, 4.200000::numeric), (%L::uuid, 2.000000, 2.000000, 2.000000),
    (%L::uuid, 20.000000, 20.000000, 20.000000)$$, :'a', :'b', :'bag'),
  'materials come from the recipe, scaled ×2 with wastage');
select is((select extra_cost from public.production_order_list where id = :'o1'), 160.0000::numeric, 'extra costs are totalled');
select is((select number from public.production_orders where id = :'o1'), null, 'drafts have no number');

select lives_ok(format('select public.complete_production(%L)', :'o1'), 'complete the order');
select ok((select number like 'PRD-%-000001' and status = 'completed' from public.production_orders where id = :'o1'),
  'completed with a PRD number');
select results_eq(format($$select product_id, qty from public.stock_levels where warehouse_id = %L
  and product_id in (%L, %L, %L, %L) order by product_id$$, :'main', :'a', :'b', :'bag', :'mix'),
  format($$select * from (values (%L::uuid, 95.800000::numeric), (%L::uuid, 48.000000::numeric),
    (%L::uuid, 80.000000::numeric), (%L::uuid, 20.000000::numeric)) v order by 1$$, :'a', :'b', :'bag', :'mix'),
  'materials left stock and the packs entered it');
-- 4.2 × 200 + 2 × 400 + 20 × 10 = 1,840 materials + 160 extra = 2,000 → 100 per pack
select results_eq(format('select material_cost, total_cost, unit_cost from public.production_order_list where id = %L', :'o1'),
  $$values (1840.0000::numeric, 2000.0000::numeric, 100.000000::numeric)$$, 'cost = materials at average + extra costs');
select is((select c.cost from public.production_line_costs_visible(:'o1') c join public.production_order_lines l on l.id = c.line_id where l.product_id = :'a'), 840.0000::numeric,
  'each material line records its cost');
select is((select avg_cost from public.product_costs where product_id = :'mix'), 100.000000::numeric,
  'the made product enters stock at its production cost');
select results_eq(format($$select movement_type::text, count(*)::int from public.stock_movements where reference_id = %L
  group by 1 order by 1$$, :'o1'), $$values ('production_in', 1), ('production_out', 3)$$, 'ledger shows production movements');
select throws_ok(format($$select public.save_production_order(jsonb_build_object('organizationId', %L, 'id', %L, 'recipeId', %L,
  'warehouseId', %L, 'docDate', current_date, 'outputQty', 1))$$, :'org', :'o1', :'r1', :'main'), '22023', null,
  'completed orders cannot be edited');
select throws_ok(format($$update public.production_order_lines set qty = 1 where order_id = %L$$, :'o1'), '42501', null,
  'clients cannot write production lines directly');

-- short stock rolls everything back (no number used)
select (public.save_production_order(jsonb_build_object('organizationId', :'org', 'recipeId', :'r1', 'warehouseId', :'main',
  'docDate', current_date, 'outputQty', 2000))).id as big \gset
select throws_ok(format('select public.complete_production(%L)', :'big'), 'P0013', null, 'not enough material blocks completion');
select is((select status::text from public.production_orders where id = :'big'), 'draft', 'the order stays a draft');
select lives_ok(format('select public.delete_production_draft(%L)', :'big'), 'drafts can be deleted');
select throws_ok(format('select public.delete_production_draft(%L)', :'o1'), '22023', null, 'completed orders cannot be deleted');

-- ---------------------------------------------------------------- versions & where used
select lives_ok(format($$select public.save_recipe(jsonb_build_object('organizationId', %L, 'id', %L, 'productId', %L,
  'outputQty', 10, 'outputUnitId', %L, 'lines', jsonb_build_array(jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 2.5),
  jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 10))))$$, :'org', :'r1', :'mix', :'pcs', :'a', :'kg', :'bag', :'pcs'),
  'editing a used recipe');
select results_eq(format('select version, is_active from public.recipes where product_id = %L order by version', :'mix'),
  $$values (1, false), (2, true)$$, 'a used recipe is kept; the edit becomes version 2');
select results_eq(format('select version, consumed_base from public.product_where_used(%L)', :'a'),
  $$values (2, 0.000000::numeric), (1, 4.200000::numeric)$$, 'where used lists both versions and what was consumed');

-- ---------------------------------------------------------------- reports
select results_eq(format('select qty, total_cost, avg_unit_cost from public.report_production(%L, null, null)', :'org'),
  $$values (20.000000::numeric, 2000.00::numeric, 100.0000::numeric)$$, 'production report');
select results_eq(format($$select qty, cost, used_in from public.report_materials_consumed(%L, null, null) where product_id = %L$$, :'org', :'a'),
  $$values (4.200000::numeric, 840.00::numeric, 'Mixed pack'::text)$$, 'materials consumed report');

select tests.authenticate_as(:'sales');
select is((select total_cost from public.report_production(:'org', null, null)), null, 'sales staff do not see production cost');
select is((select count(*)::int from public.production_order_costs where order_id = :'o1'), 0, 'sales staff cannot read extra cost lines');
select throws_ok(format('select public.complete_production(%L)', :'o1'), '42501', null, 'sales staff cannot run production');

select tests.authenticate_as(:'bob');
select is((select count(*)::int from public.production_order_list where organization_id = :'org'), 0,
  'other tenants see no production orders');
select throws_ok(format('select public.product_where_used(%L)', :'a'), '42501', null, 'other tenants cannot look up where used');

-- ---------------------------------------------------------------- reversal
select tests.authenticate_as(:'own');
select lives_ok(format($$select public.reverse_production(%L, 'Wrong batch')$$, :'o1'), 'reverse the order');
select results_eq(format($$select product_id, qty from public.stock_levels where warehouse_id = %L
  and product_id in (%L, %L) order by product_id$$, :'main', :'a', :'mix'),
  format($$select * from (values (%L::uuid, 100.000000::numeric), (%L::uuid, 0.000000::numeric)) v order by 1$$, :'a', :'mix'),
  'reversal puts the materials back and takes the packs out');
select is((select avg_cost from public.product_costs where product_id = :'a'), 200.000000::numeric,
  'materials come back at the cost they left at');
select is((select count(*)::int from public.report_production(:'org', null, null)), 0, 'reversed orders leave the production report');

-- ---------------------------------------------------------------- closed month
select tests.clear_authentication();
insert into public.accounting_periods (organization_id, period_month, status) values (:'org', '2020-01-01', 'closed');
select tests.authenticate_as(:'own');
select (public.save_production_order(jsonb_build_object('organizationId', :'org', 'recipeId', (select id from public.recipes where product_id = :'mix' and is_active),
  'warehouseId', :'main', 'docDate', '2020-01-15', 'outputQty', 10))).id as old \gset
select throws_ok(format('select public.complete_production(%L)', :'old'), 'P0010', null, 'production cannot be dated in a closed month');

select * from finish();
rollback;
