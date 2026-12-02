-- Reports & dashboard: netting of returns, profit at posting cost, sales tax summary/detail,
-- stock valuation as of a date, movement, slow-moving, withholding, cost hiding, isolation.
begin;
select plan(24);

select tests.create_user('rp-owner@a.test') as owner \gset
select tests.create_user('rp-sales@a.test') as sales \gset
select tests.create_user('rp-b@b.test') as bob \gset
select tests.create_org(:'owner', 'rp-org') as org \gset
select tests.create_org(:'bob', 'rp-org-b') as org_b \gset
select tests.add_member(:'org', :'sales', 'sales');

select id as l from public.units where organization_id = :'org' and code = 'L' \gset
select id as wh from public.warehouses where organization_id = :'org' and is_default \gset
insert into public.categories (organization_id, name) values (:'org', 'Solvents') returning id as cat \gset
insert into public.hs_codes (organization_id, code, description) values (:'org', '2902.3000', 'Toluene') returning id as hs \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate, category_id, hs_code_id)
  values (:'org', 'TOL', 'Toluene', :'l', 100, :'cat', :'hs') returning id as tol \gset
insert into public.parties (organization_id, name, is_customer, tax_status, ntn) values (:'org', 'Reg Co', true, 'registered', '1234567-1') returning id as reg \gset
insert into public.parties (organization_id, name, is_customer) values (:'org', 'Walk-in', true) returning id as unreg \gset
insert into public.parties (organization_id, name, is_supplier, tax_status, ntn) values (:'org', 'Vendor', true, 'registered', '7654321-1') returning id as sup \gset

select tests.authenticate_as(:'owner');
select null from public.record_opening_stock(:'org', :'tol', :'wh', 100, :'l', 60, '2026-07-01');
create function pg_temp.post(p_kind text, p_party uuid, p_date text, p_qty numeric, p_rate numeric) returns uuid language sql as $$
  select (public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', current_setting('t.org'), 'kind', p_kind,
    'partyId', p_party, 'warehouseId', current_setting('t.wh'), 'docDate', p_date,
    'lines', jsonb_build_array(jsonb_build_object('productId', current_setting('t.tol'), 'unitId', current_setting('t.l'),
      'qty', p_qty, 'rate', p_rate))))).id)).id;
$$;
select null from (select set_config('t.org', :'org', true), set_config('t.wh', :'wh', true), set_config('t.tol', :'tol', true), set_config('t.l', :'l', true)) x;

select pg_temp.post('sale', :'reg', '2026-08-01', 10, 100) as s1 \gset
select pg_temp.post('sale', :'unreg', '2026-08-15', 5, 100) as s2 \gset
select null from public.post_invoice((public.create_return_note(:'s1',
  jsonb_build_array(jsonb_build_object('originalLineId', (select id from public.invoice_lines where invoice_id = :'s1'), 'qty', 2)))).id);  -- −200, cost −120
select pg_temp.post('purchase', :'sup', '2026-09-05', 50, 70) as p1 \gset
select null from public.record_payment(jsonb_build_object('organizationId', :'org', 'direction', 'receipt', 'partyId', :'reg',
  'paymentDate', '2026-09-01', 'amount', 900, 'withheldAmount', 44));

-- ---------- sales / profit
select results_eq(format($$select label, value, tax, total, cost, profit, margin from public.report_trade(%L, 'sales', null, null, 'party') where key = %L$$, :'org', :'reg'),
  $$ values ('Reg Co'::text, 800.00::numeric, 144.00::numeric, 944.00::numeric, 480.00::numeric, 320.00::numeric, 40.00::numeric) $$,
  'customer row: invoice less credit note, profit at posting cost');
select results_eq(format($$select qty, unit, value, cost, profit from public.report_trade(%L, 'sales', null, null, 'product')$$, :'org'),
  $$ values (13.000000::numeric, 'L'::text, 1300.00::numeric, 780.00::numeric, 520.00::numeric) $$, 'product row nets returned quantity');
select is((select label from public.report_trade(:'org', 'sales', null, null, 'category')), 'Solvents', 'grouped by category');
select is((select label from public.report_trade(:'org', 'sales', null, null, 'hs_code')), '2902.3000', 'grouped by HS code');
select is((select count(*)::int from public.report_trade(:'org', 'sales', null, null, 'invoice')), 3, 'per invoice: 2 sales + 1 credit note');
select is((select sum(value) from public.report_trade(:'org', 'sales', '2026-08-01', '2026-08-31', 'party')), 1500.00::numeric, 'date range excludes the later credit note');
select results_eq(format($$select value, tax from public.report_trade(%L, 'purchases', null, null, 'party')$$, :'org'),
  $$ values (3500.00::numeric, 630.00::numeric) $$, 'purchases by supplier');
select is((select cost from public.report_trade(:'org', 'purchases', null, null, 'party')), null, 'no profit columns on purchases');

-- ---------- sales tax
select results_eq(format($$select side, taxable_value, tax from public.report_sales_tax_summary(%L, null, null) where code = 'ST' order by side$$, :'org'),
  $$ values ('input'::text, 3500.00::numeric, 630.00::numeric), ('output'::text, 1300.00::numeric, 234.00::numeric) $$,
  'output ST net of the credit note; input ST from purchases');
select is((select tax from public.report_sales_tax_summary(:'org', null, null) where code = 'FT'),
  (select tax_total - 90 from public.invoices where id = :'s2'), 'further tax on the unregistered sale');
select is((select count(*)::int from public.report_sales_tax_detail(:'org', 'sales', null, null)), 3, 'detail: one row per line');
select is((select sum(sales_tax) from public.report_sales_tax_detail(:'org', 'sales', null, null)), 234.0000::numeric, 'detail sales tax adds up to the summary');
select is((select party_ntn from public.report_sales_tax_detail(:'org', 'sales', null, null) where number like 'INV%' and registered), '1234567-1', 'detail carries the buyer NTN');

-- ---------- stock
select results_eq(format($$select qty, value from public.report_stock_valuation(%L, '2026-08-31')$$, :'org'),
  $$ values (85.000000::numeric, 5100.00::numeric) $$, 'valuation as of 31 Aug: 100 − 15 at 60');
select results_eq(format($$select qty, value from public.report_stock_valuation(%L)$$, :'org'),
  $$ values (137.000000::numeric, 8720.00::numeric) $$, 'valuation today: + 2 returned at 60 + 50 bought at 70');
select results_eq(format($$select opening, qty_in, qty_out, closing from public.report_stock_movement(%L, '2026-08-01', '2026-08-31')$$, :'org'),
  $$ values (100.000000::numeric, 0.000000::numeric, 15.000000::numeric, 85.000000::numeric) $$, 'movement for August');
select is((select count(*)::int from public.report_slow_moving(:'org', 30)), 1, 'no sale for 30+ days → slow moving');
select is((select count(*)::int from public.report_slow_moving(:'org', 3650)), 0, 'but not for 10 years');

-- ---------- withholding & dashboard
select results_eq(format($$select party_name, amount, withheld from public.report_withholding(%L, null, null)$$, :'org'),
  $$ values ('Reg Co'::text, 900.0000::numeric, 44.0000::numeric) $$, 'tax withheld by customers');
select results_eq(format($$select (d -> 'sales' ->> 'value')::numeric, (d ->> 'grossProfit')::numeric, (d ->> 'received')::numeric
                           from public.dashboard_summary(%L, '2026-08-01', '2026-09-30') d$$, :'org'),
  $$ values (1500.00::numeric, 600.00::numeric, 900.00::numeric) $$, 'dashboard: sales, gross profit, cash received');
select is((select sales from public.dashboard_trend(:'org', 12) where month = '2026-08-01'), 1500.00::numeric, 'monthly trend');

-- ---------- cost hiding and isolation
select tests.authenticate_as(:'sales');
select results_eq(format($$select value, cost, profit from public.report_trade(%L, 'sales', null, null, 'product')$$, :'org'),
  $$ values (1300.00::numeric, null::numeric, null::numeric) $$, 'sales role sees revenue but not cost or profit');
select is((select (d ->> 'grossProfit') from public.dashboard_summary(:'org', '2026-08-01', '2026-09-30') d), null, 'nor profit on the dashboard');
select tests.authenticate_as(:'bob');
select throws_ok(format($$select * from public.report_trade(%L, 'sales', null, null, 'party')$$, :'org'), '42501', null,
  'other tenants cannot run reports on this organization');

select * from finish();
rollback;
