-- Usage: psql "$LOCAL_DB_URL" -f scripts/perf/bench.sql  (after load.sql; prints timings per screen query)
\set org '10000000-0000-4000-a000-000000000001'
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}', false) \g /dev/null
select id as cust from public.parties where code = 'BC10' \gset
\timing on
\echo '1 invoice list page + count'
select count(*) from public.invoice_list where organization_id = :'org' and kind = 'sale' \g /dev/null
select * from public.invoice_list where organization_id = :'org' and kind = 'sale' order by doc_date desc, created_at desc limit 25 \g /dev/null
\echo '2 invoice list search'
select * from public.invoice_list where organization_id = :'org' and kind = 'sale' and (number ilike '%0123%' or party_name ilike '%0123%') order by doc_date desc limit 25 \g /dev/null
\echo '3 payment list page'
select * from public.payment_list where organization_id = :'org' and direction = 'receipt' order by payment_date desc limit 25 \g /dev/null
\echo '4 sales by customer, FY'
select * from public.report_trade(:'org', 'sales', '2026-07-01', '2027-06-30', 'party') \g /dev/null
\echo '5 sales by product, FY'
select * from public.report_trade(:'org', 'sales', '2026-07-01', '2027-06-30', 'product') \g /dev/null
\echo '6 sales tax summary, FY'
select * from public.report_sales_tax_summary(:'org', '2026-07-01', '2027-06-30') \g /dev/null
\echo '7 sales tax detail, one month'
select * from public.report_sales_tax_detail(:'org', 'sales', '2026-11-01', '2026-11-30') \g /dev/null
\echo '8 dashboard summary, month'
select public.dashboard_summary(:'org', '2026-11-01', '2026-11-30') \g /dev/null
\echo '9 dashboard trend'
select * from public.dashboard_trend(:'org', 12) \g /dev/null
\echo '10 period overview'
select * from public.period_overview(:'org', 24) \g /dev/null
\echo '11 party statement (big customer)'
select * from public.party_statement(:'cust') \g /dev/null
\echo '12 aging'
select * from public.party_aging(:'org', 'receipt', '2026-12-03') \g /dev/null
\echo '13 activity, month'
select * from public.org_activity(:'org', '2026-11-01', '2026-12-03', null, null, null, null, 50, 0) \g /dev/null
\echo '14 stock valuation today'
select * from public.report_stock_valuation(:'org') \g /dev/null
\echo '15 party outstanding'
select public.party_outstanding(:'cust') \g /dev/null
