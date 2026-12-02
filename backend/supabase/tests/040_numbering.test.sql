begin;
select plan(8);

-- Fiscal year parity with packages/shared/tests/schemas.test.ts
select is(public.fiscal_year_of('2026-06-30', 7::smallint), 2026, 'Jun 2026 → FY2026 (July start)');
select is(public.fiscal_year_of('2026-07-01', 7::smallint), 2027, 'Jul 2026 → FY2027 (July start)');
select is(public.fiscal_year_of('2026-12-02', 1::smallint), 2026, 'January start = calendar year');

select tests.create_user('num@n.test') as u \gset
select tests.create_org(:'u', 'num-org') as org \gset

select is(public.next_document_number(:'org', 'INV', '2026-06-15'), 'INV-2026-000001', 'first number in FY');
select is(public.next_document_number(:'org', 'INV', '2026-06-16'), 'INV-2026-000002', 'sequential, no gaps');
select is(public.next_document_number(:'org', 'INV', '2026-07-01'), 'INV-2027-000001', 'resets per fiscal year');
select is(public.next_document_number(:'org', 'CN', '2026-06-16'), 'CN-2026-000001', 'independent per doc type');

-- Rollback releases the number (gap-free guarantee).
savepoint s;
select public.next_document_number(:'org', 'INV', '2026-06-17');
rollback to savepoint s;
select is(public.next_document_number(:'org', 'INV', '2026-06-18'), 'INV-2026-000003',
  'a rolled-back post does not burn a number');

select * from finish();
rollback;
