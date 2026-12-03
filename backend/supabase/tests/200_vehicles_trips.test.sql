-- Phase 5: vehicles, delivery trips (stops, expenses, dispatch → deliveries → complete,
-- cancel), invoice guard, load in litres, delivery report with per-litre levy, roles, tenants.
begin;
select plan(34);

select tests.create_user('tr-own@a.test') as own \gset
select tests.create_user('tr-ops@a.test') as ops \gset
select tests.create_user('tr-sales@a.test') as sales \gset
select tests.create_user('tr-b@b.test') as bob \gset
select tests.create_org(:'own', 'tr-org') as org \gset
select tests.create_org(:'bob', 'tr-org-b') as org_b \gset
select tests.add_member(:'org', :'ops', 'operations');
select tests.add_member(:'org', :'sales', 'sales');
select id as l from public.units where organization_id = :'org' and code = 'L' \gset
select id as kg from public.units where organization_id = :'org' and code = 'kg' \gset
select id as wh from public.warehouses where organization_id = :'org' and is_default \gset
select id as pl from public.tax_types where organization_id = :'org' and code = 'PL' \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate, tax_category)
  values (:'org', 'KER', 'Kerosene', :'l', 200, 'fixed_per_unit') returning id as ker \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate) values (:'org', 'SOD', 'Caustic soda', :'kg', 100) returning id as sod \gset
insert into public.tax_rules (organization_id, tax_type_id, tax_category, amount_per_unit, unit_id, effective_from)
  values (:'org', :'pl', 'fixed_per_unit', 10, :'l', '2020-01-01');
insert into public.parties (organization_id, name, is_customer, address) values (:'org', 'Station A', true, '{"city":"Lahore"}') returning id as c1 \gset
insert into public.parties (organization_id, name, is_customer) values (:'org', 'Factory B', true) returning id as c2 \gset

select tests.authenticate_as(:'ops');
select public.record_opening_stock(:'org', :'ker', :'wh', 20000, :'l', 150);
select public.record_opening_stock(:'org', :'sod', :'wh', 5000, :'kg', 80);
select (public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'sale', 'partyId', :'c1', 'warehouseId', :'wh',
  'lines', jsonb_build_array(jsonb_build_object('productId', :'ker', 'unitId', :'l', 'qty', 5000, 'rate', 200))))).id)).id as i1 \gset
select (public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'sale', 'partyId', :'c2', 'warehouseId', :'wh',
  'lines', jsonb_build_array(jsonb_build_object('productId', :'sod', 'unitId', :'kg', 'qty', 1000, 'rate', 100),
                             jsonb_build_object('productId', :'ker', 'unitId', :'l', 'qty', 1000, 'rate', 200))))).id)).id as i2 \gset
select (public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'sale', 'partyId', :'c2', 'warehouseId', :'wh',
  'lines', jsonb_build_array(jsonb_build_object('productId', :'sod', 'unitId', :'kg', 'qty', 1, 'rate', 100))))).id as draft \gset

-- ---------------------------------------------------------------- vehicles
select lives_ok(format($$insert into public.vehicles (organization_id, registration_no, vehicle_type, capacity_liters, driver_name)
  values (%L, 'LES-1234', 'tanker', 6000, 'Aslam')$$, :'org'), 'operations adds a vehicle');
select id as v1 from public.vehicles where organization_id = :'org' and registration_no = 'les-1234' \gset
select throws_ok(format($$insert into public.vehicles (organization_id, registration_no) values (%L, 'LES-1234')$$, :'org'),
  '23505', null, 'registration numbers are unique (case-insensitive)');
select tests.authenticate_as(:'sales');
select throws_ok(format($$insert into public.vehicles (organization_id, registration_no) values (%L, 'X-1')$$, :'org'),
  '42501', null, 'sales staff cannot add vehicles');

-- ---------------------------------------------------------------- planning
select tests.authenticate_as(:'ops');
select is((select count(*)::int from public.deliverable_invoice_list where organization_id = :'org'), 2,
  'posted sales invoices are ready to load (drafts are not)');
select results_eq(format('select liters, kg from public.deliverable_invoice_list where id = %L', :'i2'),
  $$values (1000.000::numeric, 1000.000::numeric)$$, 'load per invoice in litres and kg');
select lives_ok(format($$select public.save_trip(jsonb_build_object('organizationId', %L, 'tripDate', current_date, 'vehicleId', %L,
  'warehouseId', %L, 'route', 'Lahore ring', 'invoiceIds', jsonb_build_array(%L, %L),
  'expenses', jsonb_build_array(jsonb_build_object('category', 'fuel', 'liters', 40, 'amount', 12000))))$$,
  :'org', :'v1', :'wh', :'i1', :'i2'), 'plan a trip with two invoices and fuel');
select id as t1 from public.trips where organization_id = :'org' \gset
select ok((select number like 'TRP-%-000001' and status = 'planned' and driver_name = 'Aslam' from public.trips where id = :'t1'),
  'numbered, planned, driver taken from the vehicle');
select results_eq(format('select stops, liters, kg, invoice_value, expenses from public.trip_list where id = %L', :'t1'),
  format('select 2, 6000.000::numeric, 1000.000::numeric, (select sum(grand_total) from public.invoices where id in (%L, %L)), 12000.0000::numeric',
    :'i1', :'i2'),
  'trip load: 6,000 L + 1,000 kg, invoice value and expenses');
select is((select count(*)::int from public.deliverable_invoice_list where organization_id = :'org'), 0,
  'invoices on a trip are no longer offered');
select throws_ok(format($$select public.save_trip(jsonb_build_object('organizationId', %L, 'tripDate', current_date, 'vehicleId', %L,
  'invoiceIds', jsonb_build_array(%L)))$$, :'org', :'v1', :'i1'), '22023', null, 'an invoice can be on only one active trip');
select throws_ok(format($$select public.save_trip(jsonb_build_object('organizationId', %L, 'tripDate', current_date, 'vehicleId', %L,
  'invoiceIds', jsonb_build_array(%L)))$$, :'org', :'v1', :'draft'), '22023', null, 'drafts cannot be delivered');
select throws_ok(format($$select public.cancel_invoice(%L, 'oops')$$, :'i1'), '22023', null,
  'an invoice on an open trip cannot be cancelled');

-- ---------------------------------------------------------------- on the road
select throws_ok(format('select public.record_delivery(%L, %L, %L)', :'t1', :'i1', 'delivered'), '22023', null,
  'deliveries are recorded only after dispatch');
select lives_ok(format('select public.dispatch_trip(%L, 10500)', :'t1'), 'dispatch with opening odometer');
select throws_ok(format($$select public.save_trip(jsonb_build_object('organizationId', %L, 'id', %L, 'tripDate', current_date,
  'vehicleId', %L, 'invoiceIds', jsonb_build_array(%L)))$$, :'org', :'t1', :'v1', :'i1'), '22023', null,
  'invoices cannot change after dispatch');
select lives_ok(format($$select public.record_delivery(%L, %L, 'delivered', 'Manager Rauf')$$, :'t1', :'i1'), 'stop 1 delivered');
select throws_ok(format($$select public.record_delivery(%L, %L, 'failed')$$, :'t1', :'i2'), '22023', null,
  'a failed delivery needs a reason');
select throws_ok(format('select public.complete_trip(%L, 10620)', :'t1'), '22023', null, 'cannot complete with pending stops');
select lives_ok(format($$select public.record_delivery(%L, %L, 'failed', null, 'Gate closed')$$, :'t1', :'i2'), 'stop 2 failed');
select throws_ok(format('select public.complete_trip(%L, 10000)', :'t1'), '22023', null, 'closing odometer cannot go backwards');
select lives_ok(format('select public.complete_trip(%L, 10620)', :'t1'), 'complete the trip');
select results_eq(format('select status::text, distance_km, delivered, failed from public.trip_list where id = %L', :'t1'),
  $$values ('completed'::text, 120.0::numeric, 1, 1)$$, 'completed: 120 km, one delivered, one failed');
select is((select count(*)::int from public.deliverable_invoice_list where id = :'i2'), 1,
  'the failed invoice can go on another trip');
select lives_ok(format($$select public.save_trip_expenses(%L, jsonb_build_array(jsonb_build_object('category', 'fuel', 'amount', 12000),
  jsonb_build_object('category', 'toll', 'amount', 600)))$$, :'t1'), 'expenses can be added after completion');

-- ---------------------------------------------------------------- report
-- delivered: invoice 1 = 5,000 L, levy 10/L = 50,000
select results_eq(format('select trips, invoices, failed, liters, per_unit_levy, expenses, distance_km, expense_per_liter from public.report_deliveries(%L, null, null)', :'org'),
  $$values (1::bigint, 1::bigint, 1::bigint, 5000.000::numeric, 50000.00::numeric, 12600.00::numeric, 120.0::numeric, 2.5200::numeric)$$,
  'delivery report per vehicle with per-litre levy and expenses');

select tests.authenticate_as(:'sales');
select is((select expenses from public.report_deliveries(:'org', null, null)), null, 'sales staff do not see trip expenses');
select is((select expenses from public.trip_list where id = :'t1'), null, '… on the trip list either');
select is((select count(*)::int from public.trip_list where id = :'t1'), 1, 'sales staff can follow deliveries');
select throws_ok(format('select public.dispatch_trip(%L)', :'t1'), '42501', null, 'sales staff cannot run trips');

-- ---------------------------------------------------------------- cancel
select tests.authenticate_as(:'ops');
select (public.save_trip(jsonb_build_object('organizationId', :'org', 'tripDate', current_date, 'vehicleId', :'v1',
  'invoiceIds', jsonb_build_array(:'i2')))).id as t2 \gset
select lives_ok(format($$select public.cancel_trip(%L, 'Truck broke down')$$, :'t2'), 'cancel a planned trip');
select is((select count(*)::int from public.deliverable_invoice_list where id = :'i2'), 1, 'cancelling releases its invoices');
select throws_ok(format($$select public.cancel_trip(%L, 'x')$$, :'t1'), '22023', null, 'completed trips cannot be cancelled');

-- ---------------------------------------------------------------- tenants
select tests.authenticate_as(:'bob');
select is((select count(*)::int from public.trip_list where organization_id = :'org'), 0, 'other tenants see no trips');
select throws_ok(format($$select public.save_trip(jsonb_build_object('organizationId', %L, 'tripDate', current_date, 'vehicleId', %L))$$,
  :'org', :'v1'), '42501', null, 'other tenants cannot plan trips for you');

select * from finish();
rollback;
