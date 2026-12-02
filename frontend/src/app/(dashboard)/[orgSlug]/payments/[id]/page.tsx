import type { Metadata } from 'next';
import { PaymentDetailPage } from '@/features/payments/pages';

export const metadata: Metadata = { title: 'Payment' };

export default async function Page({
  params,
}: {
  params: Promise<{ orgSlug: string; id: string }>;
}) {
  const { orgSlug, id } = await params;
  return <PaymentDetailPage orgSlug={orgSlug} id={id} />;
}
