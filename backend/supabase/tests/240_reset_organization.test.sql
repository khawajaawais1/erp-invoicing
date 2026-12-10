-- The owner clears all records of an organization (fresh start); other orgs untouched.
begin;
select plan(14);

select tests.create_user('rst-own@a.test') as own \gset
select tests.create_user('rst-adm@a.test') as adm \gset
select tests.create_user('rst-b@b.test') as bob \gset
select tests.create_org(:'own', 'rst-org') as org \gset
select tests.create_org(:'bob', 'rst-org-b') as org_b \gset
select tests.add_member(:'org', :'adm', 'admin');
select name as org_name from public.organizations where id = :'org' \gset

create function pg_temp.fill(p_org uuid) returns void language plpgsql as $$
declare
  v_kg uuid := (select id from public.units where organization_id = p_org and code = 'kg');
  v_wh uuid := (select id from public.warehouses where organization_id = p_org and is_default);
  v_p uuid; v_c uuid; v_s uuid; v_inv uuid;
begin
  insert into public.products (organization_id, sku, name, base_unit_id) values (p_org, 'ACE', 'Acetone', v_kg) returning id into v_p;
  insert into public.parties (organization_id, name, is_customer) values (p_org, 'Buyer', true) returning id into v_c;
  insert into public.parties (organization_id, name, is_supplier) values (p_org, 'Vendor', true) returning id into v_s;
  perform public.record_opening_stock(p_org, v_p, v_wh, 50, v_kg, 100);
  v_inv := (public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', p_org, 'kind', 'sale', 'partyId', v_c,
    'warehouseId', v_wh, 'lines', jsonb_build_array(jsonb_build_object('productId', v_p, 'unitId', v_kg, 'qty', 5, 'rate', 300))))).id)).id;
  perform public.record_payment(jsonb_build_object('organizationId', p_org, 'direction', 'receipt', 'partyId', v_c, 'amount', 100,
    'allocations', jsonb_build_array(jsonb_build_object('invoiceId', v_inv, 'amount', 100))));
  perform public.post_invoice((public.create_return_note(v_inv)).id);
end $$;

select tests.authenticate_as(:'bob');
select pg_temp.fill(:'org_b');
select tests.authenticate_as(:'own');
select pg_temp.fill(:'org');

select tests.authenticate_as(:'adm');
select throws_ok(format($$select public.reset_organization_data(%L, %L)$$, :'org', :'org_name'), '42501', null,
  'an admin cannot clear records');
select tests.authenticate_as(:'bob');
select throws_ok(format($$select public.reset_organization_data(%L, %L)$$, :'org', :'org_name'), '42501', null,
  'another organization''s owner cannot');
select tests.authenticate_as(:'own');
select throws_ok(format($$select public.reset_organization_data(%L, 'wrong name')$$, :'org'), '22023',
  'Type the organization name exactly to confirm', 'the name must be typed to confirm');

select lives_ok(format($$select public.reset_organization_data(%L, %L)$$, :'org', upper(:'org_name')),
  'the owner clears the transactions (name matched case-insensitively)');
select tests.clear_authentication();
select is((select count(*)::int from public.invoices where organization_id = :'org'), 0, 'no invoices or notes left');
select is((select count(*)::int from public.payments where organization_id = :'org'), 0, 'no payments left');
select is((select count(*)::int from public.stock_movements where organization_id = :'org'), 0, 'no stock entries left');
select is((select coalesce(sum(qty_on_hand), 0) from public.product_costs where organization_id = :'org'), 0::numeric, 'stock is zero');
select is((select count(*)::int from public.document_sequences where organization_id = :'org'), 0, 'numbering starts again');
select is((select count(*)::int from public.products where organization_id = :'org'), 1, 'products are kept');
select is((select count(*)::int from public.parties where organization_id = :'org'), 2, 'customers and suppliers are kept');
select ok(exists (select 1 from public.audit_logs where organization_id = :'org' and 'records_cleared' = any (changed_columns)),
  'the clear-out is in the activity log');

select tests.authenticate_as(:'own');
select lives_ok(format($$select public.reset_organization_data(%L, %L, true)$$, :'org', :'org_name'),
  'clearing again with master data removes products and parties too');
select tests.clear_authentication();
select results_eq(format($$select (select count(*)::int from public.products where organization_id = %L) + (select count(*)::int from public.parties where organization_id = %L),
  (select count(*)::int from public.invoices where organization_id = %L)$$, :'org', :'org', :'org_b'),
  $$values (0, 2)$$, 'master data is gone here; the other organization keeps its records');

select * from finish();
rollback;
