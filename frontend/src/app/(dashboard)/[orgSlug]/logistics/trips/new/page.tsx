import type { Metadata } from 'next';
import { TripNewPage } from '@/features/logistics/pages';

export const metadata: Metadata = { title: 'New trip' };

export default async function Page({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <TripNewPage orgSlug={orgSlug} />;
}
