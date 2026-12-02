-- Payments: receipts & supplier payments, allocation, withholding, invoice status,
-- voiding, statements, aging, permissions, tenant isolation.
begin;
select plan(33);

select tests.create_user('pay-owner@a.test') as owner \gset
select tests.create_user('pay-acct@a.test') as acct \gset
select tests.create_user('pay-sales@a.test') as sales \gset
select tests.create_user('pay-b@b.test') as bob \gset
select tests.create_org(:'owner', 'pay-org') as org \gset
select tests.create_org(:'bob', 'pay-org-b') as org_b \gset
select tests.add_member(:'org', :'acct', 'accountant');
select tests.add_member(:'org', :'sales', 'sales');

select id as l from public.units where organization_id = :'org' and code = 'L' \gset
select id as wh from public.warehouses where organization_id = :'org' and is_default \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate, purchase_rate) values (:'org', 'TOL', 'Toluene', :'l', 1000, 800) returning id as tol \gset
insert into public.parties (organization_id, name, is_customer, tax_status, ntn, payment_terms_days) values (:'org', 'Buyer', true, 'registered', '1234567-1', 30) returning id as cust \gset
insert into public.parties (organization_id, name, is_supplier, tax_status, ntn) values (:'org', 'Vendor', true, 'registered', '7654321-1') returning id as sup \gset

select tests.authenticate_as(:'owner');
select null from public.record_opening_stock(:'org', :'tol', :'wh', 100, :'l', 800, '2026-07-01');

create function pg_temp.sale(p_date text, p_qty numeric) returns uuid language sql as $$
  select (public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', current_setting('t.org'), 'kind', 'sale',
    'partyId', current_setting('t.cust'), 'warehouseId', current_setting('t.wh'), 'docDate', p_date,
    'lines', jsonb_build_array(jsonb_build_object('productId', current_setting('t.tol'), 'unitId', current_setting('t.l'),
      'qty', p_qty, 'rate', 1000))))).id)).id;
$$;
select null from (select set_config('t.org', :'org', true), set_config('t.cust', :'cust', true), set_config('t.wh', :'wh', true),
       set_config('t.tol', :'tol', true), set_config('t.l', :'l', true)) x;

select pg_temp.sale('2026-08-01', 1) as inv_a \gset
select pg_temp.sale('2026-09-01', 2) as inv_b \gset
select results_eq(format('select grand_total, due_date from public.invoices where id in (%L, %L) order by doc_date', :'inv_a', :'inv_b'),
  $$ values (1180.0000::numeric, '2026-08-31'::date), (2360.0000::numeric, '2026-10-01'::date) $$, 'two sales invoices: 1,180 and 2,360');

-- ---------- permissions
select tests.authenticate_as(:'sales');
select throws_ok(format($$select public.record_payment(jsonb_build_object('organizationId', %L, 'direction', 'receipt', 'partyId', %L, 'amount', 10))$$,
  :'org', :'cust'), '42501', null, 'sales staff cannot record payments');

select tests.authenticate_as(:'acct');
select throws_ok(format($$insert into public.payments (organization_id, direction, number, fiscal_year, payment_date, party_id, amount)
  values (%L, 'receipt', 'X-1', 2027, current_date, %L, 1)$$, :'org', :'cust'), '42501', null, 'payments cannot be inserted directly');

-- ---------- receipt with partial allocation
select (public.record_payment(jsonb_build_object('organizationId', :'org', 'direction', 'receipt', 'partyId', :'cust',
  'paymentDate', '2026-08-15', 'method', 'cheque', 'reference', 'CHQ 1001', 'amount', 1000,
  'allocations', jsonb_build_array(jsonb_build_object('invoiceId', :'inv_a', 'amount', 1000))))).id as r1 \gset
select is((select number from public.payments where id = :'r1'), 'RCT-2027-000001', 'receipts are numbered per fiscal year');
select results_eq(format('select status::text, amount_paid, balance from public.invoices where id = %L', :'inv_a'),
  $$ values ('partially_paid'::text, 1000.0000::numeric, 180.0000::numeric) $$, 'invoice A partially paid');
select throws_ok(format($$select public.allocate_payment(%L, jsonb_build_array(jsonb_build_object('invoiceId', %L, 'amount', 1)))$$, :'r1', :'inv_b'),
  '22023', null, 'cannot allocate more than the payment');
select throws_ok(format($$select public.record_payment(jsonb_build_object('organizationId', %L, 'direction', 'receipt', 'partyId', %L,
  'amount', 500, 'allocations', jsonb_build_array(jsonb_build_object('invoiceId', %L, 'amount', 500))))$$, :'org', :'cust', :'inv_a'),
  '22023', null, 'cannot allocate more than the invoice balance');
select is((select count(*)::int from public.payments where organization_id = :'org'), 1, 'a failed receipt leaves nothing behind');

-- ---------- withholding settles the invoice
select (public.record_payment(jsonb_build_object('organizationId', :'org', 'direction', 'receipt', 'partyId', :'cust',
  'paymentDate', '2026-09-10', 'method', 'bank_transfer', 'amount', 2000, 'withheldAmount', 180,
  'allocations', jsonb_build_array(jsonb_build_object('invoiceId', :'inv_a', 'amount', 180), jsonb_build_object('invoiceId', :'inv_b', 'amount', 2000))))).id as r2 \gset
select results_eq(format('select status::text, balance from public.invoices where id in (%L, %L) order by doc_date', :'inv_a', :'inv_b'),
  $$ values ('paid'::text, 0.0000::numeric), ('partially_paid'::text, 360.0000::numeric) $$, 'A paid (incl. tax withheld), B partly paid');
select results_eq(format('select number, unallocated from public.payments where id = %L', :'r2'),
  $$ values ('RCT-2027-000002'::text, 0.0000::numeric) $$, 'failed receipt burnt no number; this one fully allocated');

-- ---------- on-account receipt
select (public.record_payment(jsonb_build_object('organizationId', :'org', 'direction', 'receipt', 'partyId', :'cust',
  'paymentDate', '2026-09-20', 'method', 'cash', 'amount', 500))).id as r3 \gset
select is((select unallocated from public.payments where id = :'r3'), 500.0000::numeric, 'unallocated receipt stays on account');
select is(public.party_outstanding(:'cust'), -140.0000::numeric, 'outstanding = 3,540 invoiced − 3,680 received');

-- ---------- statement
select is((select count(*)::int from public.party_statement(:'cust')), 5, 'statement: 2 invoices + 3 receipts');
select is((select balance from public.party_statement(:'cust') order by line_no desc limit 1), -140.0000::numeric, 'statement closing balance = outstanding');
select results_eq(format($$select entry_type, debit, credit, balance from public.party_statement(%L, '2026-09-01') order by line_no limit 2$$, :'cust'),
  $$ values ('brought_forward'::text, 180.0000::numeric, 0::numeric, 180.0000::numeric), ('sale'::text, 2360.0000::numeric, 0::numeric, 2540.0000::numeric) $$,
  'statement from a date starts with the balance brought forward');
select results_eq(format($$select debit, credit from public.party_statement(%L) where doc_id = %L$$, :'cust', :'r2'),
  $$ values (0::numeric, 2180.0000::numeric) $$, 'receipt credits the cash plus the tax withheld');

-- ---------- aging
select results_eq(format($$select not_due, d1_30, d31_60, on_account, total from public.party_aging(%L, 'receipt', '2026-10-20')$$, :'org'),
  $$ values (0::numeric, 360.0000::numeric, 0::numeric, 500.0000::numeric, -140.0000::numeric) $$, 'aging: B 19 days late, 500 on account');

-- ---------- allocate on-account money later
select lives_ok(format($$select public.allocate_payment(%L, jsonb_build_array(jsonb_build_object('invoiceId', %L, 'amount', 360)))$$, :'r3', :'inv_b'),
  'on-account receipt allocated later');
select results_eq(format('select (select status::text from public.invoices where id = %L), unallocated from public.payments where id = %L', :'inv_b', :'r3'),
  $$ values ('paid'::text, 140.0000::numeric) $$, 'B paid, 140 still on account');
select throws_ok(format($$select public.cancel_invoice(%L, 'Wrong customer')$$, :'inv_b'), '22023', null,
  'an invoice with payments cannot be cancelled');

-- ---------- void
select lives_ok(format($$select public.void_payment(%L, 'Cheque bounced')$$, :'r2'), 'receipt voided');
select results_eq(format('select status::text, balance from public.invoices where id in (%L, %L) order by doc_date', :'inv_a', :'inv_b'),
  $$ values ('partially_paid'::text, 180.0000::numeric), ('partially_paid'::text, 2000.0000::numeric) $$, 'voiding reverses its allocations');
select throws_ok(format($$select public.void_payment(%L, 'again')$$, :'r2'), '22023', null, 'cannot void twice');
select is(public.party_outstanding(:'cust'), 2040.0000::numeric, 'outstanding after the void');
select is((select balance from public.party_statement(:'cust') order by line_no desc limit 1), 2040.0000::numeric, 'statement still agrees');

-- ---------- return of a paid invoice → credit balance, not cancelled
select pg_temp.sale('2026-10-01', 1) as inv_c \gset
select null from public.record_payment(jsonb_build_object('organizationId', :'org', 'direction', 'receipt', 'partyId', :'cust',
  'paymentDate', '2026-10-02', 'amount', 1180, 'allocations', jsonb_build_array(jsonb_build_object('invoiceId', :'inv_c', 'amount', 1180))));
select tests.authenticate_as(:'owner');
select null from public.post_invoice((public.create_return_note(:'inv_c')).id);
select results_eq(format('select status::text, balance from public.invoices where id = %L', :'inv_c'),
  $$ values ('paid'::text, -1180.0000::numeric) $$, 'fully returned paid invoice stays paid with a refund due');

-- ---------- supplier payments
select (public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'purchase', 'partyId', :'sup',
  'warehouseId', :'wh', 'docDate', '2026-08-05', 'lines', jsonb_build_array(jsonb_build_object('productId', :'tol', 'unitId', :'l', 'qty', 10, 'rate', 800))))).id)).id as pur \gset
select tests.authenticate_as(:'acct');
select throws_ok(format($$select public.record_payment(jsonb_build_object('organizationId', %L, 'direction', 'receipt', 'partyId', %L, 'amount', 1))$$,
  :'org', :'sup'), '22023', null, 'receipts are only from customers');
select (public.record_payment(jsonb_build_object('organizationId', :'org', 'direction', 'payment', 'partyId', :'sup',
  'paymentDate', '2026-08-20', 'amount', 9440, 'allocations', jsonb_build_array(jsonb_build_object('invoiceId', :'pur', 'amount', 9440))))).id as p1 \gset
select results_eq(format('select y.number, i.status::text from public.payments y, public.invoices i where y.id = %L and i.id = %L', :'p1', :'pur'),
  $$ values ('PMT-2027-000001'::text, 'paid'::text) $$, 'supplier payment numbered separately and settles the purchase');
select is(public.party_outstanding(:'sup'), 0.0000::numeric, 'nothing owed to the supplier');

-- ---------- isolation
select tests.authenticate_as(:'bob');
select is((select count(*)::int from public.payment_list where organization_id = :'org'), 0, 'other tenants see no payments');
select is((select count(*)::int from public.party_statement(:'cust')), 0, 'other tenants get an empty statement');
select is((select count(*)::int from public.party_aging(:'org')), 0, 'other tenants get no aging');
select throws_ok(format($$select public.void_payment(%L, 'x')$$, :'r1'), '42501', null, 'other tenants cannot void payments');

select * from finish();
rollback;
