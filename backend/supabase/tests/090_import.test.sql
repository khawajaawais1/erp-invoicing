begin;
select plan(7);

select tests.create_user('imp@a.test') as u \gset
select tests.create_user('imp-sales@a.test') as sales \gset
select tests.create_org(:'u', 'imp-org') as org \gset
select tests.add_member(:'org', :'sales', 'sales');

select tests.authenticate_as(:'u');
insert into public.hs_codes (organization_id, code, description, default_tax_rate) values (:'org', '2902.3000', 'Toluene', 18);

select results_eq(
  format($$select * from public.import_products(%L, %L::jsonb)$$, :'org', '[
    {"sku":"TOL-1","name":"Toluene","category":"Solvents","brand":"Shell","hs_code":"2902.3000","base_unit":"L","sale_rate":"350","purchase_rate":"310","pack_unit":"drum","pack_factor":"200","opening_qty":"400","opening_cost":"305"},
    {"sku":"ACE-1","name":"Acetone","category":"solvents","base_unit":"L","sale_rate":"500"}
  ]'),
  $$ values (2, 0, 1) $$, 'imports two new products with one opening balance');
select is((select count(*)::int from public.categories where organization_id = :'org'), 1, 'category matched case-insensitively');
select is((select pu.factor from public.product_units pu join public.units u on u.id = pu.unit_id where u.code = 'drum' and pu.organization_id = :'org'), 200.000000000000::numeric,
  'packaging unit imported');
select is((select qty_on_hand from public.product_list where sku = 'TOL-1'), 400.000000::numeric, 'opening stock imported');

select results_eq(
  format($$select * from public.import_products(%L, %L::jsonb)$$, :'org', '[{"sku":"tol-1","name":"Toluene (Pure)","base_unit":"L","sale_rate":"360"}]'),
  $$ values (0, 1, 0) $$, 'existing SKU is updated (case-insensitive)');

select throws_like(
  format($$select * from public.import_products(%L, %L::jsonb)$$, :'org', '[{"sku":"OK-1","name":"Ok","base_unit":"L"},{"sku":"BAD","name":"Bad","base_unit":"barrel"}]'),
  'Row 2: Unit barrel does not exist', 'a bad row aborts the whole batch and names the row');
select is((select count(*)::int from public.products where sku = 'OK-1'), 0, 'nothing from the failed batch was saved');

select * from finish();
rollback;
