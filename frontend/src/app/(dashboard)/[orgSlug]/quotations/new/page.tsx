import type { Metadata } from 'next';
import { InvoiceNewPage } from '@/features/invoices/pages';

export const metadata: Metadata = { title: 'New — Quotations' };

export default async function Page({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <InvoiceNewPage section="quotations" orgSlug={orgSlug} />;
}
