import type { Metadata } from 'next';
import { PeriodsPage } from '@/features/periods/pages';

export const metadata: Metadata = { title: 'Monthly records' };

export default async function Page({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <PeriodsPage orgSlug={orgSlug} />;
}
