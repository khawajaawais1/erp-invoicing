import type { Metadata } from 'next';
import { PaymentNewPage } from '@/features/payments/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Record payment' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <PaymentNewPage orgSlug={orgSlug} sp={sp} />;
}
