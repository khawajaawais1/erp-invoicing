import type { Metadata } from 'next';
import { InvoiceEditPage } from '@/features/invoices/pages';

export const metadata: Metadata = { title: 'Edit — Quotations' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; id: string }>;
}) {
  const { orgSlug, id } = await params;
  return <InvoiceEditPage section="quotations" orgSlug={orgSlug} id={id} />;
}
