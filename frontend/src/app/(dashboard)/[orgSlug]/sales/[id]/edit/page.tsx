import type { Metadata } from 'next';
import { InvoiceEditPage } from '@/features/invoices/pages';

export const metadata: Metadata = { title: 'Edit — Sales invoices' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; id: string }>;
}) {
  const { orgSlug, id } = await params;
  return <InvoiceEditPage section="sales" orgSlug={orgSlug} id={id} />;
}
