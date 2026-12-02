-- FBR e-invoicing settings, write-only token, server-only result recording, email log.
begin;
select plan(17);

select tests.create_user('ei-owner@a.test') as owner \gset
select tests.create_user('ei-sales@a.test') as sales \gset
select tests.create_user('ei-viewer@a.test') as viewer \gset
select tests.create_user('ei-b@b.test') as bob \gset
select tests.create_org(:'owner', 'ei-org') as org \gset
select tests.create_org(:'bob', 'ei-org-b') as org_b \gset
select tests.add_member(:'org', :'sales', 'sales');
select tests.add_member(:'org', :'viewer', 'viewer');

select id as l from public.units where organization_id = :'org' and code = 'L' \gset
select id as wh from public.warehouses where organization_id = :'org' and is_default \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate) values (:'org', 'P1', 'Prod', :'l', 100) returning id as prod \gset
insert into public.parties (organization_id, name, is_customer, is_supplier, tax_status, ntn) values (:'org', 'Buyer', true, true, 'registered', '1234567-1') returning id as cust \gset

select tests.authenticate_as(:'owner');
select null from public.record_opening_stock(:'org', :'prod', :'wh', 100, :'l', 50, '2026-07-01');
select (public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'sale', 'partyId', :'cust', 'warehouseId', :'wh',
  'docDate', '2026-12-01', 'lines', jsonb_build_array(jsonb_build_object('productId', :'prod', 'unitId', :'l', 'qty', 1, 'rate', 100))))).id)).id as inv \gset
select (public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'purchase', 'partyId', :'cust', 'warehouseId', :'wh',
  'docDate', '2026-12-01', 'lines', jsonb_build_array(jsonb_build_object('productId', :'prod', 'unitId', :'l', 'qty', 1, 'rate', 50))))).id)).id as pur \gset

-- ---------- settings and token
select tests.authenticate_as(:'sales');
select throws_ok(format($$select public.save_einvoice_settings(%L, true, 'sandbox')$$, :'org'), '42501', null, 'sales cannot change FBR settings');
select throws_ok(format($$select public.set_einvoice_token(%L, 'sandbox', 'secret-token-123456')$$, :'org'), '42501', null, 'sales cannot set the token');

select tests.authenticate_as(:'owner');
select lives_ok(format($$select public.save_einvoice_settings(%L, true, 'sandbox', 'SN001')$$, :'org'), 'owner enables sandbox');
select lives_ok(format($$select public.set_einvoice_token(%L, 'sandbox', 'secret-token-123456')$$, :'org'), 'owner saves the token');
select results_eq(format('select environment, token_hint from public.einvoice_token_status(%L)', :'org'),
  $$ values ('sandbox'::text, '…3456'::text) $$, 'only a hint of the token is shown');
select throws_ok('select token from public.einvoice_credentials', '42501', null, 'even the owner cannot read the token');
select throws_ok(format($$select public.record_einvoice_result(%L, %L, 'sandbox', 'post', 'SN001', 'accepted', 200, 'FAKE123', '{}', '{}'::jsonb, '{}'::jsonb, 1)$$,
  :'owner', :'inv'), '42501', null, 'clients cannot record an FBR result (no forged stamps)');

-- ---------- server (service role) records results
select tests.clear_authentication();
set local role service_role;
select is((select token from public.einvoice_credentials where organization_id = :'org'), 'secret-token-123456', 'the server can read the token');
select throws_ok(format($$select public.record_einvoice_result(%L, %L, 'sandbox', 'post', 'SN001', 'accepted', 200, '1234567DI1', '{}', '{}'::jsonb, '{}'::jsonb, 1)$$,
  :'viewer', :'inv'), '42501', null, 'the user is re-checked: viewers cannot submit');
select throws_ok(format($$select public.record_einvoice_result(%L, %L, 'sandbox', 'post', 'SN001', 'accepted', 200, '1234567DI1', '{}', '{}'::jsonb, '{}'::jsonb, 1)$$,
  :'bob', :'inv'), '42501', null, 'other tenants cannot submit');
select throws_ok(format($$select public.record_einvoice_result(%L, %L, 'sandbox', 'post', null, 'accepted', 200, 'X', '{}', '{}'::jsonb, '{}'::jsonb, 1)$$,
  :'owner', :'pur'), '22023', null, 'purchases are not reported to FBR');
select lives_ok(format($$select public.record_einvoice_result(%L, %L, 'sandbox', 'post', 'SN001', 'rejected', 200, null, '{"[0052] Invalid HS"}', '{}'::jsonb, '{}'::jsonb, 5)$$,
  :'sales', :'inv'), 'a rejection is logged');
select lives_ok(format($$select public.record_einvoice_result(%L, %L, 'sandbox', 'post', 'SN001', 'accepted', 200, '1234567DI1702000000001', '{}', '{}'::jsonb, '{}'::jsonb, 5)$$,
  :'sales', :'inv'), 'an acceptance is logged');
select results_eq(format('select fbr_invoice_number, fbr_environment from public.invoices where id = %L', :'inv'),
  $$ values ('1234567DI1702000000001'::text, 'sandbox'::text) $$, 'invoice stamped with the FBR number');
select throws_ok(format($$select public.record_einvoice_result(%L, %L, 'sandbox', 'post', 'SN001', 'accepted', 200, '999', '{}', '{}'::jsonb, '{}'::jsonb, 1)$$,
  :'sales', :'inv'), '23505', null, 'an invoice is accepted only once');
reset role;

-- ---------- email log and isolation
select tests.authenticate_as(:'viewer');
select throws_ok(format($$select public.record_invoice_email(%L, '{a@b.test}', '{}', 'Invoice', 'sent', 'id1', null)$$, :'inv'),
  '42501', null, 'viewers cannot email invoices');
select tests.authenticate_as(:'bob');
select is((select count(*)::int from public.einvoice_submissions where organization_id = :'org'), 0, 'other tenants see no submissions');

select * from finish();
rollback;
