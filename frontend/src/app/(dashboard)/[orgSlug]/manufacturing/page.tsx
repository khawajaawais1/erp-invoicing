import type { Metadata } from 'next';
import { ProductionListPage } from '@/features/manufacturing/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Manufacturing' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <ProductionListPage orgSlug={orgSlug} sp={sp} />;
}
