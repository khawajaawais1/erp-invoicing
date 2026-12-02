import type { Metadata } from 'next';
import { PartyNewPage } from '@/features/parties/pages';

export const metadata: Metadata = { title: 'New customer' };

export default async function Page({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <PartyNewPage kind="customers" orgSlug={orgSlug} />;
}
