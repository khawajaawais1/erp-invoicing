-- Master data: per-org defaults, role-based writes, cross-tenant FK protection.
begin;
select plan(20);

select tests.create_user('md-owner@a.test') as owner \gset
select tests.create_user('md-inv@a.test') as inv \gset
select tests.create_user('md-sales@a.test') as sales \gset
select tests.create_user('md-viewer@a.test') as viewer \gset
select tests.create_user('md-acc@a.test') as acc \gset
select tests.create_user('md-b@b.test') as bob \gset
select tests.create_org(:'owner', 'md-org-a') as org_a \gset
select tests.create_org(:'bob', 'md-org-b') as org_b \gset
select tests.add_member(:'org_a', :'inv', 'inventory');
select tests.add_member(:'org_a', :'sales', 'sales');
select tests.add_member(:'org_a', :'viewer', 'viewer');
select tests.add_member(:'org_a', :'acc', 'accountant');

select is((select count(*)::int from public.units where organization_id = :'org_a' and is_system), 15,
  'new organizations get the standard units');
select is((select code::text from public.warehouses where organization_id = :'org_a' and is_default), 'MAIN',
  'new organizations get a default warehouse');

select id as l_a from public.units where organization_id = :'org_a' and code = 'L' \gset
select id as drum_a from public.units where organization_id = :'org_a' and code = 'drum' \gset
select id as l_b from public.units where organization_id = :'org_b' and code = 'L' \gset

-- ---------- role-based writes
select tests.authenticate_as(:'inv');
select lives_ok(format($$insert into public.products (organization_id, sku, name, base_unit_id, sale_rate, purchase_rate)
  values (%L, 'TOL-001', 'Toluene', %L, 350, 310)$$, :'org_a', :'l_a'), 'inventory can create products');
select id as tol from public.products where sku = 'TOL-001' \gset
select is((select count(*)::int from public.product_units where product_id = :'tol' and is_base and factor = 1), 1,
  'base packaging row is created automatically');
select lives_ok(format($$insert into public.product_units (organization_id, product_id, unit_id, factor) values (%L, %L, %L, 200)$$,
  :'org_a', :'tol', :'drum_a'), 'inventory can add a drum = 200 L packaging unit');
select throws_ok(format($$delete from public.product_units where product_id = %L and is_base$$, :'tol'), '22023', null,
  'the base packaging row cannot be deleted');
select throws_ok(format($$update public.product_units set factor = 5 where product_id = %L and is_base$$, :'tol'), '23514', null,
  'the base packaging row keeps factor 1');

select tests.authenticate_as(:'sales');
select throws_ok(format($$insert into public.products (organization_id, sku, name, base_unit_id) values (%L, 'X1', 'X', %L)$$,
  :'org_a', :'l_a'), '42501', null, 'sales cannot create products');
select lives_ok(format($$insert into public.parties (organization_id, name, is_customer) values (%L, 'Acme Paints', true)$$, :'org_a'),
  'sales can create customers');
select throws_ok(format($$insert into public.parties (organization_id, name, is_customer, tax_status) values (%L, 'No NTN', true, 'registered')$$, :'org_a'),
  '23514', null, 'registered parties need an NTN or STRN');

select tests.authenticate_as(:'acc');
select lives_ok(format($$insert into public.hs_codes (organization_id, code, description, default_tax_rate) values (%L, '2902.3000', 'Toluene', 18)$$, :'org_a'),
  'accountant can maintain HS codes');
select throws_ok(format($$insert into public.categories (organization_id, name) values (%L, 'Solvents')$$, :'org_a'), '42501', null,
  'accountant cannot edit categories');

select tests.authenticate_as(:'viewer');
select is_empty(format($$update public.products set name = 'hacked' where id = %L returning id$$, :'tol'),
  'viewer cannot edit products');
select throws_ok($$delete from public.products$$, '42501', null, 'products cannot be hard-deleted (archive only)');

-- ---------- tenant isolation
select tests.authenticate_as(:'bob');
select is((select count(*)::int from public.products where organization_id = :'org_a'), 0, 'bob cannot see org A products');
select is((select count(*)::int from public.parties where organization_id = :'org_a'), 0, 'bob cannot see org A parties');
select throws_ok(format($$insert into public.products (organization_id, sku, name, base_unit_id) values (%L, 'B1', 'B', %L)$$,
  :'org_b', :'l_a'), '23503', null, 'org B product cannot use an org A unit (composite FK)');
select throws_ok(format($$insert into public.products (organization_id, sku, name, base_unit_id) values (%L, 'B1', 'B', %L)$$,
  :'org_a', :'l_b'), '42501', null, 'bob cannot insert into org A');

-- A user in BOTH orgs still cannot move rows between them.
select tests.clear_authentication();
select tests.add_member(:'org_b', :'inv', 'inventory');
select tests.authenticate_as(:'inv');
select throws_ok(format($$update public.products set organization_id = %L where id = %L$$, :'org_b', :'tol'), '42501', null,
  'organization_id is immutable');

-- ---------- plan limit
select tests.clear_authentication();
update public.plans set max_products = 1 where id = (select plan_id from public.organizations where id = :'org_a');
select tests.authenticate_as(:'inv');
select throws_ok(format($$insert into public.products (organization_id, sku, name, base_unit_id) values (%L, 'TOL-002', 'Xylene', %L)$$,
  :'org_a', :'l_a'), 'P0011', null, 'plan product limit is enforced');

select * from finish();
rollback;
