import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus, Upload } from 'lucide-react';
import { can } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/shared/page-header';
import { getLookups } from '@/features/master-data/queries';
import { ProductsTable, type ProductRow } from '@/features/products/components/products-table';
import { productListQuery } from '@/features/products/queries';
import { requireOrg } from '@/lib/auth';
import type { SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Products' };

export default async function ProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org, role } = await requireOrg(orgSlug);
  const supabase = await createClient();
  const [{ rows, total, q }, lookups, any] = await Promise.all([
    productListQuery(org.id, sp, { paged: true }),
    getLookups(org.id),
    supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', org.id),
  ]);
  const writable = can(role, 'products.write');

  return (
    <>
      <PageHeader
        title="Products"
        description="Items you buy and sell, with HS codes, packaging and pricing."
        actions={
          writable ? (
            <>
              <Button asChild variant="outline">
                <Link href={`/${org.slug}/products/import`}>
                  <Upload /> Import
                </Link>
              </Button>
              <Button asChild>
                <Link href={`/${org.slug}/products/new`}>
                  <Plus /> Add product
                </Link>
              </Button>
            </>
          ) : undefined
        }
      />
      <ProductsTable
        rows={rows as ProductRow[]}
        total={total}
        page={q.page}
        size={q.size}
        sort={q.sort}
        dir={q.dir}
        hasAny={(any.count ?? 0) > 0}
        categories={lookups.categories.map((c) => ({ value: c.id, label: c.name }))}
        brands={lookups.brands.map((b) => ({ value: b.id, label: b.name }))}
        hsCodes={lookups.hsCodes.map((h) => ({ value: h.id, label: `${h.code} ${h.description}` }))}
      />
    </>
  );
}
