import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/page-header';
import { MovementsTable, type MovementRow } from '@/features/inventory/components/movements-table';
import { movementListQuery } from '@/features/inventory/queries';
import { getLookups } from '@/features/master-data/queries';
import { requireOrg } from '@/lib/auth';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Stock ledger' };

export default async function MovementsPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org } = await requireOrg(orgSlug);
  const [{ rows, total, q }, lookups] = await Promise.all([
    movementListQuery(org.id, sp, { paged: true }),
    getLookups(org.id),
  ]);
  return (
    <>
      <PageHeader
        title="Stock ledger"
        description="Every stock movement, newest first. Correct a mistake with a new movement; the owner can also delete opening stock, adjustments and transfers."
      />
      <MovementsTable
        rows={rows as MovementRow[]}
        total={total}
        page={q.page}
        size={q.size}
        sort={q.sort}
        dir={q.dir}
        warehouses={lookups.warehouses.map((w) => ({ value: w.id, label: w.name }))}
      />
    </>
  );
}
