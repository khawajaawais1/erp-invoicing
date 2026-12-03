import type { Metadata } from 'next';
import { DeliveriesReportPage } from '@/features/reports/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Deliveries report' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <DeliveriesReportPage orgSlug={orgSlug} sp={sp} />;
}
