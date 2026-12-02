import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { can } from '@erp/shared';
import { PageHeader } from '@/components/shared/page-header';
import { activeLookups, getLookups } from '@/features/master-data/queries';
import { ImportWizard } from '@/features/products/components/import-wizard';
import { requireOrg } from '@/lib/auth';

export const metadata: Metadata = { title: 'Import products' };

export default async function ImportProductsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const { org, role } = await requireOrg(orgSlug);
  if (!can(role, 'products.write')) notFound();
  const { warehouses } = activeLookups(await getLookups(org.id));
  return (
    <>
      <PageHeader
        title="Import products"
        description="Load your product list, packaging and opening stock from Excel or CSV."
      />
      <div className="max-w-5xl">
        <ImportWizard warehouses={warehouses} />
      </div>
    </>
  );
}
