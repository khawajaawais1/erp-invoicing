import type { Metadata } from 'next';
import { ProductionNewPage } from '@/features/manufacturing/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'New production' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <ProductionNewPage orgSlug={orgSlug} sp={sp} />;
}
