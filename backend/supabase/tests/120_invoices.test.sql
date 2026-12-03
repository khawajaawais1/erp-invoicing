-- Sales & purchase documents: save, post (numbering, stock, tax snapshot), immutability,
-- returns, cancellation, quotations, permissions, tenant isolation.
begin;
select plan(40);

select tests.create_user('inv-owner@a.test') as owner \gset
select tests.create_user('inv-sales@a.test') as sales \gset
select tests.create_user('inv-stock@a.test') as stock \gset
select tests.create_user('inv-b@b.test') as bob \gset
select tests.create_org(:'owner', 'inv-org') as org \gset
select tests.create_org(:'bob', 'inv-org-b') as org_b \gset
select tests.add_member(:'org', :'sales', 'sales');
select tests.add_member(:'org', :'stock', 'inventory');

-- arrange master data as superuser
select id as l from public.units where organization_id = :'org' and code = 'L' \gset
select id as drum from public.units where organization_id = :'org' and code = 'drum' \gset
select id as wh from public.warehouses where organization_id = :'org' and is_default \gset
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate, purchase_rate) values (:'org', 'TOL', 'Toluene', :'l', 350, 300) returning id as tol \gset
insert into public.product_units (organization_id, product_id, unit_id, factor) values (:'org', :'tol', :'drum', 200);
insert into public.parties (organization_id, name, is_customer, tax_status, ntn) values (:'org', 'Reg Buyer', true, 'registered', '1234567-1') returning id as reg \gset
insert into public.parties (organization_id, name, is_customer, payment_terms_days) values (:'org', 'Walk-in', true, 30) returning id as unreg \gset
insert into public.parties (organization_id, name, is_supplier) values (:'org', 'Supplier Co', true) returning id as sup \gset

select tests.authenticate_as(:'stock');
select public.record_opening_stock(:'org', :'tol', :'wh', 5, :'drum', 60000, '2026-07-01');   -- 1000 L @ 300

-- ---------- draft
select tests.authenticate_as(:'sales');
select (public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'sale', 'partyId', :'reg', 'warehouseId', :'wh',
  'docDate', '2026-08-01', 'lines', jsonb_build_array(jsonb_build_object('productId', :'tol', 'unitId', :'drum', 'qty', 2, 'rate', 70000))))).id as inv1 \gset
select results_eq(format('select status::text, number, value_total, tax_total, grand_total from public.invoices where id = %L', :'inv1'),
  $$ values ('draft'::text, null::text, 140000.0000::numeric, 25200.0000::numeric, 165200.0000::numeric) $$,
  'draft: 2 drums @ 70,000 + 18% sales tax, no number yet');
select is((select qty_base from public.invoice_lines where invoice_id = :'inv1'), 400.000000::numeric, 'drums converted to liters on the line');
select is((select count(*)::int from public.stock_movements where reference_id = :'inv1'), 0, 'drafts do not move stock');

select tests.authenticate_as(:'stock');
select throws_ok(format($$select public.save_invoice(jsonb_build_object('organizationId', %L, 'kind', 'sale', 'partyId', %L,
  'lines', jsonb_build_array(jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 1, 'rate', 1))))$$, :'org', :'reg', :'tol', :'l'),
  '42501', null, 'inventory staff cannot create sales invoices');
select throws_ok(format('select public.post_invoice(%L)', :'inv1'), '42501', null, 'inventory staff cannot post sales invoices');

-- ---------- post
select tests.authenticate_as(:'sales');
select lives_ok(format('select public.post_invoice(%L)', :'inv1'), 'sales posts the invoice');
select results_eq(format('select status::text, number, fiscal_year from public.invoices where id = %L', :'inv1'),
  $$ values ('posted'::text, 'INV-2027-000001'::text, 2027) $$, 'posted with a gap-free number in fiscal year 2027 (July start)');
select is((select qty from public.stock_levels where product_id = :'tol'), 600.000000::numeric, 'stock reduced by 400 L');
select is((select unit_cost from public.invoice_lines where invoice_id = :'inv1'), 300.000000::numeric, 'line records the cost of goods sold');
select is((select party_snapshot ->> 'ntn' from public.invoices where id = :'inv1'), '1234567-1', 'buyer details are frozen on the invoice');
select is((select count(*)::int from public.invoice_line_taxes where invoice_id = :'inv1' and code = 'ST' and amount = 25200), 1,
  'tax result is snapshotted per line');

-- ---------- immutability
select throws_ok(format($$update public.invoices set grand_total = 1 where id = %L$$, :'inv1'), '42501', null, 'clients cannot update invoices');
select throws_ok(format($$select public.save_invoice(jsonb_build_object('id', %L, 'organizationId', %L, 'partyId', %L,
  'lines', jsonb_build_array(jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 1, 'rate', 1))))$$, :'inv1', :'org', :'reg', :'tol', :'l'),
  '42501', null, 'posted invoices cannot be edited');
select throws_ok(format('select public.delete_invoice_draft(%L)', :'inv1'), '42501', null, 'posted invoices cannot be deleted');
select tests.clear_authentication();
update public.tax_rules set rate = 25 where organization_id = :'org' and tax_category is null and buyer_status is null
  and tax_type_id = (select id from public.tax_types where organization_id = :'org' and code = 'ST');
select is((select tax_total from public.invoices where id = :'inv1'), 25200.0000::numeric, 'later rate changes never alter posted invoices');
update public.tax_rules set rate = 18 where organization_id = :'org' and tax_category is null and buyer_status is null
  and tax_type_id = (select id from public.tax_types where organization_id = :'org' and code = 'ST');

-- ---------- failed post burns no number
select tests.authenticate_as(:'sales');
select (public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'sale', 'partyId', :'unreg', 'warehouseId', :'wh',
  'docDate', '2026-08-02', 'lines', jsonb_build_array(jsonb_build_object('productId', :'tol', 'unitId', :'drum', 'qty', 100, 'rate', 70000))))).id as big \gset
select throws_ok(format('select public.post_invoice(%L)', :'big'), 'P0013', null, 'insufficient stock blocks posting');
select is((select status::text from public.invoices where id = :'big'), 'draft', 'the failed invoice stays a draft');
select (public.save_invoice(jsonb_build_object('id', :'big', 'organizationId', :'org', 'partyId', :'unreg', 'warehouseId', :'wh',
  'docDate', '2026-08-02', 'lines', jsonb_build_array(jsonb_build_object('productId', :'tol', 'unitId', :'l', 'qty', 100, 'rate', 350))))).id as inv2 \gset
select is((select due_date from public.invoices where id = :'inv2'), '2026-09-01'::date, 'due date follows the party''s 30-day terms');
select lives_ok(format('select public.post_invoice(%L)', :'inv2'), 'corrected draft posts');
select is((select number from public.invoices where id = :'inv2'), 'INV-2027-000002', 'no number was burned by the failed attempt');
select is((select tax_total from public.invoices where id = :'inv2'), 7700.0000::numeric, 'unregistered buyer: 18% ST + 4% further tax on 35,000');

-- ---------- returns
select (public.create_return_note(:'inv1', jsonb_build_array(jsonb_build_object(
  'originalLineId', (select id from public.invoice_lines where invoice_id = :'inv1'), 'qty', 1)), 'Leaking drum')).id as cn1 \gset
select results_eq(format('select kind::text, status::text, grand_total from public.invoices where id = %L', :'cn1'),
  $$ values ('credit_note'::text, 'draft'::text, 82600.0000::numeric) $$, 'draft credit note for 1 drum at the original price and tax');
select ok((select n.doc_date >= o.doc_date and n.doc_date = greatest((now() at time zone 'Asia/Karachi')::date, o.doc_date)
            from public.invoices n join public.invoices o on o.id = n.original_invoice_id where n.id = :'cn1'),
  'credit note is dated today in the org time zone, never before its invoice');
select lives_ok(format('select public.post_invoice(%L)', :'cn1'), 'credit note posts');
select alike((select number from public.invoices where id = :'cn1'), 'CN-%-000001', 'credit notes have their own sequence');
select is((select qty from public.stock_levels where product_id = :'tol'), 700.000000::numeric, 'returned drum is back in stock');
select is((select balance from public.invoices where id = :'inv1'), 82600.0000::numeric, 'original invoice balance reduced by the credit note');
select throws_ok(format($$select public.create_return_note(%L, jsonb_build_array(jsonb_build_object('originalLineId', %L, 'qty', 2)))$$,
  :'inv1', (select id from public.invoice_lines where invoice_id = :'inv1')), '22023', null, 'cannot return more than was sold');

select lives_ok(format($$select public.cancel_invoice(%L, 'Customer cancelled')$$, :'inv1'), 'cancel issues a credit note for the rest');
select is((select status::text from public.invoices where id = :'inv1'), 'cancelled', 'fully credited invoice is cancelled');
select is((select (now() at time zone o.timezone)::date from public.organizations o where o.id = :'org'), (now() at time zone 'Asia/Karachi')::date,
  'documents are dated in the organization time zone');
select is((select qty from public.stock_levels where product_id = :'tol'), 900.000000::numeric, 'all stock from the cancelled invoice is back');

-- ---------- purchases
select tests.authenticate_as(:'stock');
select (public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'purchase', 'partyId', :'sup', 'warehouseId', :'wh',
  'docDate', '2026-08-03', 'supplierReference', 'SUP-77',
  'lines', jsonb_build_array(jsonb_build_object('productId', :'tol', 'unitId', :'drum', 'qty', 10, 'rate', 64000))))).id as pur \gset
select lives_ok(format('select public.post_invoice(%L)', :'pur'), 'inventory staff post a purchase');
select is((select qty from public.stock_levels where product_id = :'tol'), 2900.000000::numeric, 'purchase adds 2,000 L');
select is((select unit_cost from public.invoice_lines where invoice_id = :'pur'), 320.000000::numeric, 'purchase cost is the value excluding tax');
select throws_ok(format($$select public.post_invoice((public.save_invoice(jsonb_build_object('organizationId', %L, 'kind', 'purchase', 'partyId', %L,
  'warehouseId', %L, 'supplierReference', 'sup-77', 'lines', jsonb_build_array(jsonb_build_object('productId', %L, 'unitId', %L, 'qty', 1, 'rate', 1))))).id)$$,
  :'org', :'sup', :'wh', :'tol', :'l'), '23505', null, 'the same supplier invoice number cannot be entered twice');

-- ---------- quotations
select tests.authenticate_as(:'sales');
select (public.save_invoice(jsonb_build_object('organizationId', :'org', 'kind', 'quotation', 'partyId', :'reg',
  'lines', jsonb_build_array(jsonb_build_object('productId', :'tol', 'unitId', :'drum', 'qty', 3, 'rate', 69000))))).id as qt \gset
select lives_ok(format('select public.post_invoice(%L)', :'qt'), 'quotation is issued (no warehouse needed)');
select is((select count(*)::int from public.stock_movements where reference_id = :'qt'), 0, 'quotations never move stock');
select (public.convert_quotation(:'qt')).id as from_qt \gset
select results_eq(format('select (select status::text from public.invoices where id = %L), status::text, converted_from_id from public.invoices where id = %L', :'qt', :'from_qt'),
  format($$ values ('converted'::text, 'draft'::text, %L::uuid) $$, :'qt'), 'quotation converts to a draft invoice and is marked converted');

-- ---------- isolation
select tests.authenticate_as(:'bob');
select is((select count(*)::int from public.invoice_list where organization_id = :'org'), 0, 'other tenants see no invoices');

select * from finish();
rollback;
