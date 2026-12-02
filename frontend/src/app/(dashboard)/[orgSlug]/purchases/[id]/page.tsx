import type { Metadata } from 'next';
import { InvoiceDetailPage } from '@/features/invoices/pages';

export const metadata: Metadata = { title: 'Purchases' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; id: string }>;
}) {
  const { orgSlug, id } = await params;
  return <InvoiceDetailPage section="purchases" orgSlug={orgSlug} id={id} />;
}
