import type { Metadata } from 'next';
import { RecipeNewPage } from '@/features/manufacturing/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'New recipe' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <RecipeNewPage orgSlug={orgSlug} sp={sp} />;
}
