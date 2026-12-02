import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Hourglass } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { requireOrg } from '@/lib/auth';
import { ALL_MODULES, CURRENT_PHASE } from '@/lib/modules';

/**
 * Placeholder for modules that ship in later phases. Real module routes (e.g.
 * /[orgSlug]/products) are static segments and take precedence over this one.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ module: string }>;
}): Promise<Metadata> {
  const { module } = await params;
  return { title: ALL_MODULES.find((m) => m.path === module)?.label ?? 'Not found' };
}

export default async function ModulePlaceholder({
  params,
}: {
  params: Promise<{ orgSlug: string; module: string }>;
}) {
  const { orgSlug, module } = await params;
  await requireOrg(orgSlug);
  const mod = ALL_MODULES.find((m) => m.path === module);
  if (!mod || mod.phase <= CURRENT_PHASE) notFound();
  return (
    <>
      <PageHeader title={mod.label} />
      <EmptyState
        icon={Hourglass}
        title={`${mod.label} is coming in Phase ${Number.isInteger(mod.phase) ? String(mod.phase) : `${String(Math.floor(mod.phase))}B`}`}
        description="This module is planned and will appear here once built."
      />
    </>
  );
}
