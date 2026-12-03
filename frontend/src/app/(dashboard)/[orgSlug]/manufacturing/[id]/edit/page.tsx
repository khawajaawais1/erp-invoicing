import type { Metadata } from 'next';
import { ProductionEditPage } from '@/features/manufacturing/pages';

export const metadata: Metadata = { title: 'Edit production' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; id: string }>;
}) {
  const { orgSlug, id } = await params;
  return <ProductionEditPage orgSlug={orgSlug} id={id} />;
}
