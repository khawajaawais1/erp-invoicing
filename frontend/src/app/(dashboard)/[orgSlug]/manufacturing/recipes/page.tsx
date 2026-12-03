import type { Metadata } from 'next';
import { RecipeListPage } from '@/features/manufacturing/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Recipes' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <RecipeListPage orgSlug={orgSlug} sp={sp} />;
}
