-- Owners can delete any entry; its stock, payment and return effects are undone first.
begin;
select plan(38);

select tests.create_user('del-own@a.test') as own \gset
select tests.create_user('del-adm@a.test') as adm \gset
select tests.create_user('del-b@b.test') as bob \gset
select tests.create_org(:'own', 'del-org') as org \gset
select tests.create_org(:'bob', 'del-org-b') as org_b \gset
select tests.add_member(:'org', :'adm', 'admin');

select id as kg from public.units where organization_id = :'org' and code = 'kg' \gset
select id as pcs from public.units where organization_id = :'org' and code = 'pcs' \gset
select id as wh from public.warehouses where organization_id = :'org' and is_default \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate) values (:'org', 'ACE', 'Acetone', :'kg', 300) returning id as ace \gset
insert into public.products (organization_id, sku, name, base_unit_id) values (:'org', 'UNUSED', 'Never used', :'kg') returning id as unused \gset
insert into public.parties (organization_id, name, is_customer) values (:'org', 'Walk-in', true) returning id as cust \gset
insert into public.parties (organization_id, name, is_supplier) values (:'org', 'Vendor', true) returning id as sup \gset
insert into public.parties (organization_id, name, is_customer) values (:'org', 'Spare', true) returning id as spare \gset

select tests.authenticate_as(:'own');
create function pg_temp.doc(p_kind text, p_party uuid, p_qty numeric, p_rate numeric) returns uuid language sql as $$
  select (public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', current_setting('t.org'), 'kind', p_kind,
    'partyId', p_party, 'warehouseId', current_setting('t.wh'),
    'lines', jsonb_build_array(jsonb_build_object('productId', current_setting('t.ace'), 'unitId', current_setting('t.kg'),
      'qty', p_qty, 'rate', p_rate))))).id)).id;
$$;
select null from (select set_config('t.org', :'org', true), set_config('t.wh', :'wh', true),
  set_config('t.ace', :'ace', true), set_config('t.kg', :'kg', true)) s;

select pg_temp.doc('purchase', :'sup', 10, 100) as p1 \gset
select pg_temp.doc('purchase', :'sup', 10, 200) as p2 \gset
select pg_temp.doc('sale', :'cust', 5, 300) as s1 \gset
select results_eq(format('select qty_on_hand, avg_cost from public.product_costs where product_id = %L', :'ace'),
  $$values (15.000000::numeric, 150.000000::numeric)$$, 'start: 20 bought at 100 and 200, 5 sold');

-- ---------------------------------------------------------------- who may delete
select tests.authenticate_as(:'adm');
select throws_ok(format($$select public.delete_record(%L, 'invoice', %L)$$, :'org', :'p2'), '42501',
  'Only the owner can delete entries', 'an admin cannot delete');
select tests.authenticate_as(:'bob');
select throws_ok(format($$select public.delete_record(%L, 'invoice', %L)$$, :'org', :'p2'), '42501', null,
  'another organization''s owner cannot delete');
select throws_ok(format($$select public.delete_record(%L, 'invoice', %L)$$, :'org_b', :'p2'), 'P0002', null,
  'naming their own organization does not reach ours');
select tests.authenticate_as(:'own');

-- ---------------------------------------------------------------- a posted purchase
select lives_ok(format($$select public.delete_record(%L, 'invoice', %L)$$, :'org', :'p2'), 'the owner deletes a posted purchase');
select is((select count(*)::int from public.invoices where id = :'p2'), 0, 'the purchase is gone');
select results_eq(format('select qty_on_hand, avg_cost from public.product_costs where product_id = %L', :'ace'),
  $$values (5.000000::numeric, 100.000000::numeric)$$, 'stock and average cost are rebuilt without it');
select is((select qty from public.stock_levels where product_id = :'ace' and warehouse_id = :'wh'), 5.000000::numeric,
  'warehouse stock is rebuilt');
select is((select count(*)::int from public.stock_movements where reference_id = :'p2'), 0, 'its stock movements are removed');
select ok(exists (select 1 from public.audit_logs where table_name = 'invoices' and row_id = :'p2' and action = 'delete'),
  'the deletion is in the audit log');

select throws_ok(format($$select public.delete_record(%L, 'invoice', %L)$$, :'org', :'p1'), 'P0013', null,
  'deleting the only purchase of goods already sold is refused (stock would go negative)');
select is((select count(*)::int from public.invoices where id = :'p1'), 1, 'and nothing was deleted');

-- ---------------------------------------------------------------- a paid sale
select (public.record_payment(jsonb_build_object('organizationId', :'org', 'direction', 'receipt', 'partyId', :'cust',
  'amount', (select grand_total from public.invoices where id = :'s1'),
  'allocations', jsonb_build_array(jsonb_build_object('invoiceId', :'s1',
    'amount', (select grand_total from public.invoices where id = :'s1')))))).id as rc \gset
select lives_ok(format($$select public.delete_record(%L, 'invoice', %L)$$, :'org', :'s1'), 'a paid sale can be deleted');
select results_eq(format('select allocated_total, unallocated > 0 from public.payments where id = %L', :'rc'),
  $$values (0.0000::numeric, true)$$, 'its receipt stays, now unallocated (an advance)');
select is((select qty_on_hand from public.product_costs where product_id = :'ace'), 10.000000::numeric, 'the sold goods are back in stock');

-- ---------------------------------------------------------------- payments
select pg_temp.doc('sale', :'cust', 2, 300) as s2 \gset
select (public.record_payment(jsonb_build_object('organizationId', :'org', 'direction', 'receipt', 'partyId', :'cust', 'amount', 100,
  'allocations', jsonb_build_array(jsonb_build_object('invoiceId', :'s2', 'amount', 100))))).id as rc2 \gset
select lives_ok(format($$select public.delete_record(%L, 'payment', %L)$$, :'org', :'rc2'), 'a payment can be deleted');
select results_eq(format('select status::text, amount_paid from public.invoices where id = %L', :'s2'),
  $$values ('posted'::text, 0.0000::numeric)$$, 'the invoice is unpaid again');

-- ---------------------------------------------------------------- returns
select null from public.cancel_invoice(:'s2', 'Wrong customer');
select id as cn from public.invoices where original_invoice_id = :'s2' \gset
select lives_ok(format($$select public.delete_record(%L, 'invoice', %L)$$, :'org', :'cn'), 'a credit note can be deleted');
select results_eq(format('select status::text, credited_total, cancel_reason from public.invoices where id = %L', :'s2'),
  $$values ('posted'::text, 0.0000::numeric, null::text)$$, 'the cancelled original is live again');
select is((select qty_on_hand from public.product_costs where product_id = :'ace'), 8.000000::numeric,
  'the returned goods leave stock again');

select null from public.post_invoice((public.create_return_note(:'s2')).id);
select lives_ok(format($$select public.delete_record(%L, 'invoice', %L)$$, :'org', :'s2'), 'an invoice with a return can be deleted');
select is((select count(*)::int from public.invoices where id = :'s2' or original_invoice_id = :'s2'), 0,
  'its return note is deleted with it');
select is((select qty_on_hand from public.product_costs where product_id = :'ace'), 10.000000::numeric, 'stock is back to 10');

-- ---------------------------------------------------------------- stock entries
select null from public.adjust_stock(:'org', :'ace', :'wh', -3, :'kg', 'Spillage');
select id as adj from public.stock_movements where product_id = :'ace' and movement_type = 'adjustment' \gset
select lives_ok(format($$select public.delete_record(%L, 'stock_movement', %L)$$, :'org', :'adj'), 'a stock adjustment can be deleted');
select is((select qty_on_hand from public.product_costs where product_id = :'ace'), 10.000000::numeric, 'the adjustment is undone');
select id as mv_p1 from public.stock_movements where reference_id = :'p1' \gset
select throws_ok(format($$select public.delete_record(%L, 'stock_movement', %L)$$, :'org', :'mv_p1'), '22023', null,
  'a movement that belongs to an invoice must be deleted through the invoice');

-- ---------------------------------------------------------------- production
insert into public.products (organization_id, sku, name, base_unit_id) values (:'org', 'MIXP', 'Thinner', :'kg') returning id as mix \gset
select null from public.save_recipe(jsonb_build_object('organizationId', :'org', 'productId', :'mix', 'outputQty', 1, 'outputUnitId', :'kg',
  'lines', jsonb_build_array(jsonb_build_object('productId', :'ace', 'unitId', :'kg', 'qty', 1))));
select id as rcp from public.recipes where product_id = :'mix' \gset
select null from public.save_production_order(jsonb_build_object('organizationId', :'org', 'recipeId', :'rcp', 'warehouseId', :'wh',
  'docDate', current_date, 'outputQty', 4, 'outputUnitId', :'kg'));
select id as po from public.production_orders where recipe_id = :'rcp' \gset
select null from public.complete_production(:'po');
select is((select qty_on_hand from public.product_costs where product_id = :'ace'), 6.000000::numeric, 'production used 4 kg');
select throws_ok(format($$select public.delete_record(%L, 'recipe', %L)$$, :'org', :'rcp'), '23503', null,
  'a recipe used by production cannot be deleted');
select lives_ok(format($$select public.delete_record(%L, 'production', %L)$$, :'org', :'po'), 'a completed production order can be deleted');
select results_eq(format('select (select qty_on_hand from public.product_costs where product_id = %L), (select qty_on_hand from public.product_costs where product_id = %L)', :'ace', :'mix'),
  $$values (10.000000::numeric, 0.000000::numeric)$$, 'materials are back and the made goods are gone');
select lives_ok(format($$select public.delete_record(%L, 'recipe', %L)$$, :'org', :'rcp'), 'then the recipe can go');

-- ---------------------------------------------------------------- trips
insert into public.vehicles (organization_id, registration_no) values (:'org', 'LEA-1') returning id as veh \gset
select pg_temp.doc('sale', :'cust', 1, 300) as s3 \gset
select null from public.save_trip(jsonb_build_object('organizationId', :'org', 'tripDate', current_date, 'vehicleId', :'veh',
  'warehouseId', :'wh', 'invoiceIds', jsonb_build_array(:'s3')));
select id as trip from public.trips where vehicle_id = :'veh' \gset
select throws_ok(format($$select public.delete_record(%L, 'invoice', %L)$$, :'org', :'s3'), '22023', null,
  'an invoice on a planned trip cannot be deleted until it is off the trip');
select lives_ok(format($$select public.delete_record(%L, 'trip', %L)$$, :'org', :'trip'), 'a trip can be deleted');
select is((select count(*)::int from public.trip_stops where trip_id = :'trip'), 0, 'with its stops');

-- ---------------------------------------------------------------- master data
select throws_ok(format($$select public.delete_record(%L, 'product', %L)$$, :'org', :'ace'), '23503', null,
  'a product still used by entries cannot be deleted');
select lives_ok(format($$select public.delete_record(%L, 'product', %L)$$, :'org', :'unused'), 'an unused product can be deleted');
select lives_ok(format($$select public.delete_record(%L, 'party', %L)$$, :'org', :'spare'), 'an unused customer can be deleted');

-- ---------------------------------------------------------------- closed months
select (public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'purchase',
  'partyId', :'sup', 'warehouseId', :'wh', 'docDate', (date_trunc('month', current_date) - interval '1 month')::date,
  'lines', jsonb_build_array(jsonb_build_object('productId', :'ace', 'unitId', :'kg', 'qty', 1, 'rate', 100))))).id)).id as old \gset
select null from public.close_period(:'org', (date_trunc('month', current_date) - interval '1 month')::date);
select throws_ok(format($$select public.delete_record(%L, 'invoice', %L)$$, :'org', :'old'), 'P0010', null,
  'entries in a closed month cannot be deleted');

select * from finish();
rollback;
