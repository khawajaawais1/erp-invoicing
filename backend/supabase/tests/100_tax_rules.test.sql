-- Tax types & rules: seeding, permissions, overlap protection, rule resolution, preview.
begin;
select plan(27);

select tests.create_user('tx-owner@a.test') as owner \gset
select tests.create_user('tx-acc@a.test') as acc \gset
select tests.create_user('tx-sales@a.test') as sales \gset
select tests.create_user('tx-b@b.test') as bob \gset
select tests.authenticate_as(:'owner');
select (public.create_organization('Tax Org', 'tax-org', p_default_sales_tax_rate => 17, p_default_further_tax_rate => 3)).id as org \gset
select tests.clear_authentication();
select tests.create_org(:'bob', 'tax-org-b') as org_b \gset
select tests.add_member(:'org', :'acc', 'accountant');
select tests.add_member(:'org', :'sales', 'sales');

-- ---------- seeding
select results_eq(format('select code::text from public.tax_types where organization_id = %L order by sort_order', :'org'),
  $$ values ('ST'), ('FT'), ('PL') $$, 'Sales Tax, Further Tax and Petroleum Levy are seeded');
select is((select rate from public.tax_rules r join public.tax_types t on t.id = r.tax_type_id
           where r.organization_id = :'org' and t.code = 'ST' and r.tax_category is null), 17.0000::numeric,
  'onboarding sales tax rate is used');
select is((select rate from public.tax_rules r join public.tax_types t on t.id = r.tax_type_id
           where r.organization_id = :'org' and t.code = 'FT'), 3.0000::numeric, 'onboarding further tax rate is used');

-- ---------- fixtures
select id as l from public.units where organization_id = :'org' and code = 'L' \gset
select id as drum from public.units where organization_id = :'org' and code = 'drum' \gset
select id as kg from public.units where organization_id = :'org' and code = 'kg' \gset
select id as gal from public.units where organization_id = :'org' and code = 'gal' \gset
insert into public.hs_codes (organization_id, code, description) values (:'org', '2710.1921', 'Kerosene') returning id as hs_ker \gset
insert into public.products (organization_id, sku, name, base_unit_id, hs_code_id, tax_category) values (:'org', 'KER', 'Kerosene', :'l', :'hs_ker', 'fixed_per_unit') returning id as ker \gset
insert into public.product_units (organization_id, product_id, unit_id, factor) values (:'org', :'ker', :'drum', 200);
insert into public.products (organization_id, sku, name, base_unit_id) values (:'org', 'TOL', 'Toluene', :'l') returning id as tol \gset
insert into public.products (organization_id, sku, name, base_unit_id, tax_category) values (:'org', 'MED', 'Medicine', :'kg', 'exempt') returning id as med \gset
insert into public.products (organization_id, sku, name, base_unit_id, tax_category) values (:'org', 'EXP', 'Export', :'kg', 'zero_rated') returning id as exp \gset
select id as st from public.tax_types where organization_id = :'org' and code = 'ST' \gset
select id as ft from public.tax_types where organization_id = :'org' and code = 'FT' \gset
select id as pl from public.tax_types where organization_id = :'org' and code = 'PL' \gset

-- ---------- permissions
select tests.authenticate_as(:'sales');
select throws_ok(format($$insert into public.tax_rules (organization_id, tax_type_id, rate, effective_from) values (%L, %L, 5, '2026-01-01')$$, :'org', :'st'),
  '42501', null, 'sales cannot create tax rules');
select tests.authenticate_as(:'bob');
select is((select count(*)::int from public.tax_rules where organization_id = :'org'), 0, 'other tenants cannot see tax rules');
select tests.authenticate_as(:'acc');
select lives_ok(format($$insert into public.tax_rules (organization_id, tax_type_id, tax_category, amount_per_unit, unit_id, effective_from, effective_to) values (%L, %L, 'fixed_per_unit', 60, %L, '2026-01-01', '2026-06-30')$$, :'org', :'pl', :'l'),
  'accountant adds a per-liter levy');
select lives_ok(format($$insert into public.tax_rules (organization_id, tax_type_id, tax_category, amount_per_unit, unit_id, effective_from) values (%L, %L, 'fixed_per_unit', 70, %L, '2026-07-01')$$, :'org', :'pl', :'l'),
  'a rate change is a new rule with a later start date');
select throws_ok(format($$insert into public.tax_rules (organization_id, tax_type_id, tax_category, amount_per_unit, unit_id, effective_from) values (%L, %L, 'fixed_per_unit', 80, %L, '2026-08-01')$$, :'org', :'pl', :'l'),
  '23P01', null, 'overlapping rules with the same scope are rejected');
select throws_ok(format($$insert into public.tax_rules (organization_id, tax_type_id, effective_from) values (%L, %L, '2026-01-01')$$, :'org', :'pl'),
  '23514', null, 'a rule needs a rate or amount (or exempt)');
select throws_ok(format($$insert into public.tax_rules (organization_id, tax_type_id, amount_per_unit, effective_from, product_id) values (%L, %L, 5, '2026-01-01', %L)$$, :'org', :'pl', :'tol'),
  '23514', null, 'per-unit rules need a unit');

-- ---------- resolution (as accountant)
select results_eq(format($$select code, rate from public.resolve_tax_rules(%L, %L, 'registered', 'sale', '2026-12-01') where kind = 'percentage'$$, :'org', :'tol'),
  $$ values ('ST'::text, 17.0000::numeric) $$, 'registered buyer: sales tax only');
select results_eq(format($$select code, rate from public.resolve_tax_rules(%L, %L, 'unregistered', 'sale', '2026-12-01') order by code$$, :'org', :'tol'),
  $$ values ('FT'::text, 3.0000::numeric), ('ST'::text, 17.0000::numeric) $$, 'unregistered buyer: sales tax + further tax (no levy on a standard product)');
select results_eq(format($$select code from public.resolve_tax_rules(%L, %L, 'unregistered', 'purchase', '2026-12-01')$$, :'org', :'tol'),
  $$ values ('ST'::text) $$, 'further tax does not apply to purchases');
select is((select is_exempt from public.resolve_tax_rules(:'org', :'med', 'registered', 'sale', '2026-12-01') where code = 'ST'), true,
  'exempt category blocks the default sales tax rule');
select is((select rate from public.resolve_tax_rules(:'org', :'exp', 'registered', 'sale', '2026-12-01') where code = 'ST'), 0.0000::numeric,
  'zero-rated category resolves to 0%');
select is((select amount_per_unit from public.resolve_tax_rules(:'org', :'ker', 'registered', 'sale', '2026-03-15') where code = 'PL'), 60.000000::numeric,
  'levy rate in force in March');
select is((select amount_per_unit from public.resolve_tax_rules(:'org', :'ker', 'registered', 'sale', '2026-07-01') where code = 'PL'), 70.000000::numeric,
  'levy rate in force from July');

-- more specific scopes win
insert into public.tax_rules (organization_id, tax_type_id, hs_code_id, rate, effective_from) values (:'org', :'st', :'hs_ker', 0, '2000-01-01');
select is((select rate from public.resolve_tax_rules(:'org', :'ker', 'registered', 'sale', '2026-12-01') where code = 'ST'), 0.0000::numeric,
  'an HS-code rule beats the default rule');
insert into public.tax_rules (organization_id, tax_type_id, product_id, rate, effective_from) values (:'org', :'st', :'ker', 5, '2000-01-01');
select is((select rate from public.resolve_tax_rules(:'org', :'ker', 'registered', 'sale', '2026-12-01') where code = 'ST'), 5.0000::numeric,
  'a product rule beats the HS-code rule');

-- ---------- preview (resolve + compute)
select is((public.preview_line_tax(:'org', :'ker', :'drum', 2, 50000, 0, false, 'registered', 'sale', '2026-12-01') ->> 'lineTotal')::numeric,
  133000.00::numeric, '2 drums of kerosene: 100,000 + 5% ST 5,000 + levy 400 L × 70 = 28,000');
select is((public.preview_line_tax(:'org', :'tol', :'l', 100, 118, 0, true, 'unregistered', 'sale', '2026-12-01') ->> 'lineTotal')::numeric,
  11800.00::numeric, 'inclusive price is preserved exactly');

-- levy defined per gallon converts from liters (same dimension)
update public.tax_rules set unit_id = :'gal' where tax_type_id = :'pl' and effective_from = '2026-07-01';
select is((public.preview_line_tax(:'org', :'ker', :'l', 3785.411784, 100, 0, false, 'registered', 'sale', '2026-12-01') -> 'taxes' -> 1 ->> 'amount')::numeric,
  70000.00::numeric, '1,000 gal worth of liters × 70 per gallon');

-- levy in an unconvertible unit is an error, not a silent zero
update public.tax_rules set unit_id = :'kg' where tax_type_id = :'pl' and effective_from = '2026-07-01';
select throws_ok(format($$select public.preview_line_tax(%L, %L, %L, 1, 100, 0, false, 'registered', 'sale', '2026-12-01')$$, :'org', :'ker', :'l'),
  '22023', null, 'unconvertible per-unit tax is reported');

-- atomic rate change keeps the scope and leaves no gap
select id as st_default from public.tax_rules where tax_type_id = :'st' and tax_category is null and hs_code_id is null and product_id is null \gset
select lives_ok(format($$select public.change_tax_rate(%L, '2027-07-01', 19)$$, :'st_default'), 'accountant changes the default rate from a date');
select results_eq(format($$select effective_from, effective_to, rate from public.tax_rules where tax_type_id = %L and tax_category is null and hs_code_id is null and product_id is null order by effective_from$$, :'st'),
  $$ values ('2000-01-01'::date, '2027-06-30'::date, 17.0000::numeric), ('2027-07-01'::date, null::date, 19.0000::numeric) $$,
  'old rule ends the day before, new rule starts on the date');
select tests.authenticate_as(:'sales');
select throws_ok(format($$select public.change_tax_rate(%L, '2028-01-01', 20)$$, :'st_default'), '42501', null, 'sales cannot change rates');

select tests.authenticate_as(:'bob');
select throws_ok(format($$select public.preview_line_tax(%L, %L, %L, 1, 100)$$, :'org', :'tol', :'l'), '42501', null,
  'other tenants cannot preview');

select * from finish();
rollback;
