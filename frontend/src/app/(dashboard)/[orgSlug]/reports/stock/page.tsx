import type { Metadata } from 'next';
import { StockReportPage } from '@/features/reports/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Stock reports' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <StockReportPage orgSlug={orgSlug} sp={sp} />;
}
