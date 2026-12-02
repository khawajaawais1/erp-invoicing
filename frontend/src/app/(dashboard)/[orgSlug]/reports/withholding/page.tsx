import type { Metadata } from 'next';
import { WithholdingPage } from '@/features/reports/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Tax withheld' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <WithholdingPage orgSlug={orgSlug} sp={sp} />;
}
