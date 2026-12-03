import type { Metadata } from 'next';
import { RecipeDetailPage } from '@/features/manufacturing/pages';

export const metadata: Metadata = { title: 'Recipe' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; id: string }>;
}) {
  const { orgSlug, id } = await params;
  return <RecipeDetailPage orgSlug={orgSlug} id={id} />;
}
