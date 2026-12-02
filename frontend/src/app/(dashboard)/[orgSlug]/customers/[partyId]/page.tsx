import type { Metadata } from 'next';
import { PartyDetailPage } from '@/features/parties/pages';

export const metadata: Metadata = { title: 'Customer' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; partyId: string }>;
}) {
  const { orgSlug, partyId } = await params;
  return <PartyDetailPage kind="customers" orgSlug={orgSlug} partyId={partyId} />;
}
