import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/page-header';
import { MasterDataView } from '@/features/master-data/components/master-data-view';
import { MASTER_TABS, type MasterTab } from '@/features/master-data/tabs';
import { getLookups } from '@/features/master-data/queries';
import { requireOrg } from '@/lib/auth';
import { param, type SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Master data' };

export default async function MasterDataPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org } = await requireOrg(orgSlug);
  const raw = param(sp, 'tab');
  const tab: MasterTab = MASTER_TABS.some((t) => t.key === raw) ? (raw as MasterTab) : 'categories';
  const lookups = await getLookups(org.id);
  return (
    <>
      <PageHeader
        title="Master data"
        description="Categories, brands, HS codes, units and warehouses used across products and invoices."
      />
      <MasterDataView tab={tab} lookups={lookups} />
    </>
  );
}
