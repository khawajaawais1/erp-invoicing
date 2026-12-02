import type { Metadata } from 'next';
import { PartyListPage } from '@/features/parties/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Customers' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <PartyListPage kind="customers" orgSlug={orgSlug} sp={sp} />;
}
