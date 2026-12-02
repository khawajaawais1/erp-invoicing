import type { Metadata } from 'next';
import { InvoiceNewPage } from '@/features/invoices/pages';

export const metadata: Metadata = { title: 'New — Purchases' };

export default async function Page({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <InvoiceNewPage section="purchases" orgSlug={orgSlug} />;
}
