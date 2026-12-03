import type { Metadata } from 'next';
import { TripListPage } from '@/features/logistics/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Delivery trips' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <TripListPage orgSlug={orgSlug} sp={sp} />;
}
