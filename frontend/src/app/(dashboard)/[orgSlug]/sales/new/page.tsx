import type { Metadata } from 'next';
import { InvoiceNewPage } from '@/features/invoices/pages';

export const metadata: Metadata = { title: 'New — Sales invoices' };

export default async function Page({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <InvoiceNewPage section="sales" orgSlug={orgSlug} />;
}
