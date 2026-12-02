import type { Metadata } from 'next';
import { InvoiceListPage } from '@/features/invoices/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Purchases' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <InvoiceListPage section="purchases" orgSlug={orgSlug} sp={sp} />;
}
