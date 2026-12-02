import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, Boxes, Coins } from 'lucide-react';
import { can } from '@erp/shared';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Can } from '@/components/shared/can';
import { PageHeader } from '@/components/shared/page-header';
import { StockDialog } from '@/features/inventory/components/stock-dialogs';
import { StockTable, type StockRow } from '@/features/inventory/components/stock-table';
import { stockListQuery, stockSummary } from '@/features/inventory/queries';
import { activeLookups, getLookups } from '@/features/master-data/queries';
import { requireOrg } from '@/lib/auth';
import { orgFormat } from '@/lib/format';
import type { SearchParams } from '@/lib/list';

export const metadata: Metadata = { title: 'Stock' };

export default async function StockPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const { org, role } = await requireOrg(orgSlug);
  const [{ rows, total, q }, summary, lookups] = await Promise.all([
    stockListQuery(org.id, sp, { paged: true }),
    stockSummary(org.id),
    getLookups(org.id),
  ]);
  const active = activeLookups(lookups);
  const fmt = orgFormat({
    currencyCode: org.currency_code,
    locale: org.locale,
    timezone: org.timezone,
  });

  const kpis: { label: string; value: string; icon: typeof Boxes; href?: string }[] = [
    { label: 'Products tracked', value: String(summary.tracked), icon: Boxes },
    ...(can(role, 'stock.viewCost')
      ? [{ label: 'Stock value (avg cost)', value: fmt.money(summary.totalValue), icon: Coins }]
      : []),
    {
      label: 'Low-stock items',
      value: String(summary.lowStock),
      icon: AlertTriangle,
      href: `/${org.slug}/products?low=1`,
    },
  ];

  return (
    <>
      <PageHeader
        title="Stock"
        description="Quantities per warehouse. Every change is recorded in the stock ledger."
        actions={
          <Can capability="stock.adjust">
            <StockDialog mode="opening" warehouses={active.warehouses} />
            <StockDialog mode="adjust" warehouses={active.warehouses} />
            <StockDialog mode="transfer" warehouses={active.warehouses} />
          </Can>
        }
      />
      <section aria-label="Stock summary" className="mb-6 grid gap-4 sm:grid-cols-3">
        {kpis.map(({ label, value, icon: Icon, href }) => {
          const body = (
            <Card className="gap-2 py-4">
              <CardHeader className="flex flex-row items-center justify-between px-4">
                <CardDescription>{label}</CardDescription>
                <Icon className="size-4 text-muted-foreground" aria-hidden />
              </CardHeader>
              <CardContent className="px-4">
                <p className="text-2xl font-semibold tabular-nums">{value}</p>
              </CardContent>
            </Card>
          );
          return href ? (
            <Link key={label} href={href} className="rounded-xl hover:ring-2 hover:ring-ring/30">
              {body}
            </Link>
          ) : (
            <div key={label}>{body}</div>
          );
        })}
      </section>
      <StockTable
        rows={rows as StockRow[]}
        total={total}
        page={q.page}
        size={q.size}
        sort={q.sort}
        dir={q.dir}
        warehouses={lookups.warehouses.map((w) => ({ value: w.id, label: w.name }))}
        categories={lookups.categories.map((c) => ({ value: c.id, label: c.name }))}
      />
    </>
  );
}
