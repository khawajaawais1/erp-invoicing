import type { Metadata } from 'next';
import { TripDetailPage } from '@/features/logistics/pages';

export const metadata: Metadata = { title: 'Trip' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; id: string }>;
}) {
  const { orgSlug, id } = await params;
  return <TripDetailPage orgSlug={orgSlug} id={id} />;
}
