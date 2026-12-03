import type { Metadata } from 'next';
import { ProductionDetailPage } from '@/features/manufacturing/pages';

export const metadata: Metadata = { title: 'Production' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; id: string }>;
}) {
  const { orgSlug, id } = await params;
  return <ProductionDetailPage orgSlug={orgSlug} id={id} />;
}
