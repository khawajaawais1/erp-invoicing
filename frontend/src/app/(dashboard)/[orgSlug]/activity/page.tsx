import type { Metadata } from 'next';
import { ActivityPage } from '@/features/activity/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Activity' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <ActivityPage orgSlug={orgSlug} sp={sp} />;
}
