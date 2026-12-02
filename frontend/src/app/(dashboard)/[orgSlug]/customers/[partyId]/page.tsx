import type { Metadata } from 'next';
import { PartyDetailPage } from '@/features/parties/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Customer' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string; partyId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug, partyId }, sp] = await Promise.all([params, searchParams]);
  return <PartyDetailPage kind="customers" orgSlug={orgSlug} partyId={partyId} sp={sp} />;
}
