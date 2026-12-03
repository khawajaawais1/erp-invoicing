-- Monthly closing (lock + snapshot + reopen), activity log, document settings, platform admin.
begin;
select plan(36);

select tests.create_user('pd-owner@a.test') as owner \gset
select tests.create_user('pd-sales@a.test') as sales \gset
select tests.create_user('pd-acct@a.test') as acct \gset
select tests.create_user('pd-b@b.test') as bob \gset
select tests.create_user('pd-root@x.test') as root \gset
select tests.create_org(:'owner', 'pd-org') as org \gset
select tests.create_org(:'bob', 'pd-org-b') as org_b \gset
select tests.add_member(:'org', :'sales', 'sales');
select tests.add_member(:'org', :'acct', 'accountant');
insert into public.platform_admins (user_id) values (:'root');

select id as l from public.units where organization_id = :'org' and code = 'L' \gset
select id as wh from public.warehouses where organization_id = :'org' and is_default \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate) values (:'org', 'P1', 'Prod', :'l', 100) returning id as prod \gset
insert into public.parties (organization_id, name, is_customer, tax_status, ntn) values (:'org', 'Buyer', true, 'registered', '1234567-1') returning id as cust \gset

select tests.authenticate_as(:'owner');
select null from public.record_opening_stock(:'org', :'prod', :'wh', 100, :'l', 50, '2026-07-01');
create function pg_temp.draft(p_kind text, p_date text) returns uuid language sql as $$
  select (public.save_invoice(jsonb_build_object('organizationId', current_setting('t.org'), 'kind', p_kind, 'partyId', current_setting('t.cust'),
    'warehouseId', current_setting('t.wh'), 'docDate', p_date,
    'lines', jsonb_build_array(jsonb_build_object('productId', current_setting('t.prod'), 'unitId', current_setting('t.l'), 'qty', 1, 'rate', 100))))).id;
$$;
select null from (select set_config('t.org', :'org', true), set_config('t.cust', :'cust', true), set_config('t.wh', :'wh', true),
  set_config('t.prod', :'prod', true), set_config('t.l', :'l', true)) x;

select (public.post_invoice(pg_temp.draft('sale', '2026-08-10'))).id as aug_inv \gset
select pg_temp.draft('sale', '2026-08-20') as aug_draft \gset
select pg_temp.draft('quotation', '2026-08-21') as aug_quote \gset
select (public.record_payment(jsonb_build_object('organizationId', :'org', 'direction', 'receipt', 'partyId', :'cust',
  'paymentDate', '2026-08-25', 'amount', 50))).id as aug_pay \gset

-- ---------- closing
select tests.authenticate_as(:'sales');
select throws_ok(format($$select public.close_period(%L, '2026-08-01')$$, :'org'), '42501', null, 'sales cannot close a month');
select tests.authenticate_as(:'acct');
select throws_ok(format($$select public.close_period(%L, '2026-08-01')$$, :'org'), '42501', null, 'nor can accountants');
select tests.authenticate_as(:'bob');
select throws_ok(format($$select public.close_period(%L, '2026-08-01')$$, :'org'), '42501', null, 'nor other tenants');
select tests.authenticate_as(:'owner');
select throws_ok(format($$select public.close_period(%L, %L)$$, :'org', (now() at time zone 'Asia/Karachi')::date), '22023', null, 'the current month cannot be closed yet');
select lives_ok(format($$select public.close_period(%L, '2026-08-15', 'Return filed')$$, :'org'), 'owner closes August');
select throws_ok(format($$select public.close_period(%L, '2026-08-01')$$, :'org'), '22023', null, 'cannot close twice');
select results_eq(format($$select status::text, (snapshot ->> 'sales')::numeric, (snapshot ->> 'drafts')::int, (snapshot ->> 'received')::numeric
  from public.accounting_periods where organization_id = %L and period_month = '2026-08-01'$$, :'org'),
  $$ values ('closed'::text, 100.00::numeric, 1, 50.00::numeric) $$, 'snapshot freezes the month''s figures');
select ok((select closed from (select (select status = 'closed' from public.accounting_periods where organization_id = :'org' and period_month = date_trunc('month', date '2026-08-31')) as closed) x), 'any date in August is closed');

-- ---------- the lock
select tests.authenticate_as(:'acct');
select throws_ok(format($$select public.post_invoice(%L)$$, :'aug_draft'), 'P0010', 'August 2026 is closed. Date it in an open month, or ask an owner or admin to reopen it.',
  'posting into a closed month is refused');
select lives_ok(format($$select public.save_invoice(jsonb_build_object('organizationId', %L, 'id', %L, 'kind', 'sale', 'partyId', %L, 'warehouseId', %L,
  'docDate', '2026-09-02', 'lines', jsonb_build_array(jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 1, 'rate', 100))))$$,
  :'org', :'aug_draft', :'cust', :'wh', :'prod', :'l'), 'the draft can be re-dated into an open month');
select lives_ok(format($$select public.post_invoice(%L)$$, :'aug_draft'), 'and posted there');
select lives_ok(format($$select public.post_invoice(%L)$$, :'aug_quote'), 'quotations are not locked');
select throws_ok(format($$select public.record_payment(jsonb_build_object('organizationId', %L, 'direction', 'receipt', 'partyId', %L, 'paymentDate', '2026-08-30', 'amount', 10))$$,
  :'org', :'cust'), 'P0010', null, 'receipts dated in a closed month are refused');
select throws_ok(format($$select public.void_payment(%L, 'mistake')$$, :'aug_pay'), 'P0010', null, 'and so is voiding one');
select tests.authenticate_as(:'owner');
select throws_ok(format($$select public.record_opening_stock(%L, %L, %L, 5, %L, 50, '2026-08-05')$$, :'org', :'prod', :'wh', :'l'),
  'P0010', null, 'stock movements dated in a closed month are refused');
select lives_ok(format($$select public.post_invoice((public.create_return_note(%L)).id)$$, :'aug_inv'),
  'a credit note against an August invoice is dated today, so it is allowed');
select lives_ok(format($$select public.allocate_payment(%L, jsonb_build_array(jsonb_build_object('invoiceId', (select id from public.invoices where kind = 'sale' and doc_date = '2026-09-02' and organization_id = %L), 'amount', 50)))$$,
  :'aug_pay', :'org'), 'allocating an earlier receipt is allowed (allocations are not dated)');

-- ---------- overview & reopen
select results_eq(format($$select status, closed_by_name is not null, can_close from public.period_overview(%L) where period_month = '2026-08-01'$$, :'org'),
  $$ values ('closed'::text, true, false) $$, 'overview shows who closed August');
select is((select can_close from public.period_overview(:'org') where period_month = '2026-09-01'), true, 'September can be closed');
select throws_ok(format($$select public.reopen_period(%L, '2026-08-01', '')$$, :'org'), '22023', null, 'reopening needs a reason');
select tests.authenticate_as(:'sales');
select throws_ok(format($$select public.reopen_period(%L, '2026-08-01', 'please')$$, :'org'), '42501', null, 'sales cannot reopen');
select tests.authenticate_as(:'owner');
select lives_ok(format($$select public.reopen_period(%L, '2026-08-01', 'Late supplier invoice')$$, :'org'), 'owner reopens with a reason');
select lives_ok(format($$select public.record_payment(jsonb_build_object('organizationId', %L, 'direction', 'receipt', 'partyId', %L, 'paymentDate', '2026-08-30', 'amount', 10))$$,
  :'org', :'cust'), 'August accepts entries again');

-- ---------- activity
select ok((select count(*) from public.org_activity(:'org', p_table => 'accounting_periods')) >= 2, 'closing and reopening are in the activity log');
select is((select label from public.org_activity(:'org', p_table => 'invoices') where row_id = :'aug_inv' and action = 'update' limit 1),
  (select number from public.invoices where id = :'aug_inv'), 'activity rows are labelled with the document number');
select tests.authenticate_as(:'sales');
select throws_ok(format($$select * from public.org_activity(%L)$$, :'org'), '42501', null, 'sales cannot view activity');
select tests.authenticate_as(:'bob');
select throws_ok(format($$select * from public.org_activity(%L)$$, :'org'), '42501', null, 'other tenants cannot view activity');

-- ---------- document settings
select tests.authenticate_as(:'acct');
select throws_ok(format($$select public.save_document_settings(%L, '{"footer": "x"}')$$, :'org'), '42501', null, 'accountants cannot change document settings');
select tests.authenticate_as(:'owner');
select is((public.save_document_settings(:'org', '{"saleTerms": " Payment within 30 days ", "bankDetails": "HBL 1234", "junk": "x"}'::jsonb)) ->> 'saleTerms',
  'Payment within 30 days', 'owner saves document settings (trimmed, unknown keys dropped)');
select is((select settings -> 'documents' ->> 'bankDetails' from public.organizations where id = :'org'), 'HBL 1234', 'stored on the organization');

-- ---------- platform admin
select throws_ok('select * from public.admin_tenants()', '42501', null, 'owners are not platform admins');
select tests.authenticate_as(:'root');
select results_eq(format($$select members, products, owner_email from public.admin_tenants() where id = %L$$, :'org'),
  $$ values (3, 1, 'pd-owner@a.test'::text) $$, 'admin sees tenants with usage');
select lives_ok(format($$select public.admin_set_org_status(%L, 'suspended')$$, :'org_b'), 'admin suspends a tenant');
select throws_ok($$select public.admin_create_organization('X', 'x-co', 'nobody@nowhere.test')$$, 'P0002', null, 'creating a tenant needs an existing account');
select (public.admin_create_organization('Lahore Co', 'lahore-co', 'PD-SALES@a.test')).id as new_org \gset
select tests.clear_authentication();
select is((select role::text from public.organization_members where organization_id = :'new_org' and user_id = :'sales'),
  'owner', 'admin creates a tenant owned by an existing user (email is case-insensitive)');
select tests.authenticate_as(:'root');
select throws_ok($$select public.admin_save_plan(code, name, max_users, max_products, max_invoices_per_month, max_storage_mb, false, id) from public.plans where is_default$$,
  '22023', null, 'one plan must stay the default');

select * from finish();
rollback;
