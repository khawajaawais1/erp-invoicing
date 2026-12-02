import type { Metadata } from 'next';
import { TradeReportPage } from '@/features/reports/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Purchases report' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <TradeReportPage orgSlug={orgSlug} sp={sp} side="purchases" />;
}
