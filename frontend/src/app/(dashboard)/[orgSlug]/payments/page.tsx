import type { Metadata } from 'next';
import { PaymentListPage } from '@/features/payments/pages';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Payments' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  return <PaymentListPage orgSlug={orgSlug} sp={sp} />;
}
