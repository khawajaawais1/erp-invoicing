import type { Metadata } from 'next';
import { PartyNewPage } from '@/features/parties/pages';

export const metadata: Metadata = { title: 'New supplier' };

export default async function Page({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <PartyNewPage kind="suppliers" orgSlug={orgSlug} />;
}
