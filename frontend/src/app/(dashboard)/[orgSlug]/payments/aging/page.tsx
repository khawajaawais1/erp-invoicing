import type { Metadata } from 'next';
import { AgingPage } from '@/features/payments/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Aging' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <AgingPage orgSlug={orgSlug} sp={sp} />;
}
