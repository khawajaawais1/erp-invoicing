import type { Metadata } from 'next';
import { ReportsHubPage } from '@/features/reports/pages';

export const metadata: Metadata = { title: 'Reports' };

export default async function Page({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <ReportsHubPage orgSlug={orgSlug} />;
}
