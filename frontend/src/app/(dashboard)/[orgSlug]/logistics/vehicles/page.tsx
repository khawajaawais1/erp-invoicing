import type { Metadata } from 'next';
import { VehiclesPage } from '@/features/logistics/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Vehicles' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <VehiclesPage orgSlug={orgSlug} sp={sp} />;
}
