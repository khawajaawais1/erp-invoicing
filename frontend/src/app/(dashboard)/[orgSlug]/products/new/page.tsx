import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { can } from '@erp/shared';
import { PageHeader } from '@/components/shared/page-header';
import { activeLookups, getLookups } from '@/features/master-data/queries';
import { ProductForm } from '@/features/products/components/product-form';
import { requireOrg } from '@/lib/auth';

export const metadata: Metadata = { title: 'New product' };

export default async function NewProductPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { org, role } = await requireOrg(orgSlug);
  if (!can(role, 'products.write')) notFound();
  const lookups = activeLookups(await getLookups(org.id));
  return (
    <>
      <PageHeader
        title="New product"
        description="You can add packaging units (drums, bags…) and opening stock after saving."
      />
      <div className="max-w-4xl">
        <ProductForm lookups={lookups} />
      </div>
    </>
  );
}
