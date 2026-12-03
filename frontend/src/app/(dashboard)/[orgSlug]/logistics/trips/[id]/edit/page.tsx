import type { Metadata } from 'next';
import { TripEditPage } from '@/features/logistics/pages';

export const metadata: Metadata = { title: 'Edit trip' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; id: string }>;
}) {
  const { orgSlug, id } = await params;
  return <TripEditPage orgSlug={orgSlug} id={id} />;
}
