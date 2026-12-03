-- Usage: psql "$LOCAL_DB_URL" -f scripts/perf/load.sql   (LOCAL dev database only — never production)
-- Bulk load for performance testing: ~60k sales/purchase invoices, 180k lines, 30k receipts.
\timing on
set session_replication_role = default;
do $$
declare
  v_org uuid := '10000000-0000-4000-a000-000000000001';
  v_wh uuid := (select id from public.warehouses where organization_id = '10000000-0000-4000-a000-000000000001' and is_default);
  v_l uuid := (select id from public.units where organization_id = '10000000-0000-4000-a000-000000000001' and code = 'L');
  v_st uuid := (select id from public.tax_types where organization_id = '10000000-0000-4000-a000-000000000001' and code = 'ST');
begin
  perform set_config('erp.posting', 'on', true);
  update public.organizations set allow_negative_stock = true where id = v_org;
  update public.plans set max_products = 100000, max_invoices_per_month = 1000000;

  insert into public.products (organization_id, sku, name, base_unit_id, sale_rate, purchase_rate)
  select v_org, 'BULK-' || g, 'Bulk product ' || g, v_l, 100 + g % 50, 70 + g % 40 from generate_series(1, 480) g;
  insert into public.parties (organization_id, code, name, is_customer, is_supplier, tax_status, ntn, address, payment_terms_days)
  select v_org, 'BC' || g, 'Bulk customer ' || g, g % 10 <> 0, g % 10 = 0, case when g % 3 = 0 then 'unregistered' else 'registered' end::public.party_tax_status,
    case when g % 3 = 0 then null else lpad(g::text, 7, '0') || '-1' end, '{"city":"Lahore","province":"PUNJAB"}', 30
  from generate_series(1, 2000) g;

  create temp table tp as select id, row_number() over (order by sku) rn from public.products where organization_id = v_org;
  create temp table tc as select id, row_number() over (order by code) rn from public.parties where organization_id = v_org and code like 'BC%' and is_customer;
  create temp table ts as select id, row_number() over (order by code) rn from public.parties where organization_id = v_org and code like 'BC%' and is_supplier;

  -- invoices: 54k sales + 6k purchases over 17 months
  create temp table ti as
  select gen_random_uuid() id, g n,
    case when g % 10 = 0 then 'purchase' else 'sale' end::public.invoice_kind kind,
    (date '2025-07-01' + (g % 515))::date d
  from generate_series(1, 60000) g;
  insert into public.invoices (id, organization_id, kind, status, number, fiscal_year, doc_date, due_date, party_id, warehouse_id,
    value_total, tax_total, grand_total, posted_at, party_snapshot)
  select ti.id, v_org, ti.kind, 'posted',
    case when ti.kind = 'sale' then 'INV-L-' else 'PUR-L-' end || lpad(ti.n::text, 7, '0'),
    2026, ti.d, ti.d + 30,
    case when ti.kind = 'sale' then (select id from tc where rn = 1 + ti.n % 1800) else (select id from ts where rn = 1 + ti.n % 200) end,
    v_wh, 3000, 540, 3540, ti.d::timestamptz, '{}'::jsonb
  from ti;

  create temp table tl as
  select gen_random_uuid() id, ti.id inv, ti.kind, ti.d, k line_no, (select id from tp where rn = 1 + (ti.n * 7 + k) % 500) product
  from ti, generate_series(1, 3) k;
  insert into public.invoice_lines (id, organization_id, invoice_id, line_no, product_id, unit_id, qty, unit_factor, qty_base, rate,
    value, tax_total, line_total, unit_code, product_name, product_sku, unit_cost)
  select tl.id, v_org, tl.inv, tl.line_no, tl.product, v_l, 10, 1, 10, 100, 1000, 180, 1180, 'L', 'Bulk', 'BULK', 70 from tl;
  insert into public.invoice_line_taxes (organization_id, invoice_id, line_id, tax_type_id, code, name, kind, treatment, rate, base, amount, sort_order)
  select v_org, tl.inv, tl.id, v_st, 'ST', 'Sales Tax', 'percentage', 'added', 18, 1000, 180, 1 from tl;
  insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty, unit_cost, movement_date, reference_type, reference_id)
  select v_org, tl.product, v_wh, case when tl.kind = 'sale' then 'sale' else 'purchase' end::public.stock_movement_type,
    case when tl.kind = 'sale' then -10 else 10 end, 70, tl.d, 'invoice', tl.inv from tl;

  -- receipts: one per 2 sales invoices, fully allocated
  create temp table tr as select gen_random_uuid() pid, i.id inv, i.party_id, i.doc_date + 20 d, row_number() over (order by i.number) rn
    from public.invoices i where i.organization_id = v_org and i.kind = 'sale' and i.number like 'INV-L-%' and (right(i.number, 1))::int % 2 = 0;
  insert into public.payments (id, organization_id, direction, number, fiscal_year, payment_date, party_id, amount, allocated_total)
  select pid, v_org, 'receipt', 'RCT-L-' || lpad(rn::text, 7, '0'), 2026, least(d, date '2026-11-30'), party_id, 3540, 3540 from tr;
  insert into public.payment_allocations (organization_id, payment_id, invoice_id, amount) select v_org, pid, inv, 3540 from tr;
  update public.invoices i set amount_paid = 3540 from tr where tr.inv = i.id;

  update public.organizations set allow_negative_stock = false where id = v_org;
end $$;
analyze;
select (select count(*) from public.invoices) invoices, (select count(*) from public.invoice_lines) lines,
  (select count(*) from public.payments) payments, (select count(*) from public.stock_movements) movements,
  (select count(*) from public.audit_logs) audit_rows, pg_size_pretty(pg_database_size('postgres')) db_size;
