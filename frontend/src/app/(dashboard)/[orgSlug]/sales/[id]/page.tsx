import type { Metadata } from 'next';
import { InvoiceDetailPage } from '@/features/invoices/pages';

export const metadata: Metadata = { title: 'Sales invoices' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; id: string }>;
}) {
  const { orgSlug, id } = await params;
  return <InvoiceDetailPage section="sales" orgSlug={orgSlug} id={id} />;
}
