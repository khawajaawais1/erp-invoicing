import type { Metadata } from 'next';
import Link from 'next/link';
import {
  AlertTriangle,
  Banknote,
  Boxes,
  HandCoins,
  Plus,
  ReceiptText,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { can, ROLE_LABELS } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/page-header';
import { InvoiceStatusBadge } from '@/features/invoices/components/status-badge';
import { ReportFilters } from '@/features/reports/components/report-filters';
import { TrendChart, type TrendPoint } from '@/features/reports/components/trend-chart';
import { reportContext } from '@/features/reports/context';
import { tradeReport } from '@/features/reports/queries';
import type { SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Dashboard' };

interface Summary {
  sales: { value: number; total: number; count: number };
  purchases: { value: number; total: number; count: number };
  received: number;
  paid: number;
  receivables: number;
  payables: number;
  overdueReceivables: number;
  overdueCount: number;
  overduePayables: number;
  lowStock: number;
  grossProfit: number | null;
  stockValue: number | null;
  canViewCost: boolean;
}

export default async function DashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug }, sp] = await Promise.all([params, searchParams]);
  const c = await reportContext(orgSlug, sp);
  const { org, role, fmt, range } = c;
  const supabase = await createClient();
  const [summaryRes, trendRes, topCustomers, topProducts, recent, anyDocs] = await Promise.all([
    supabase.rpc('dashboard_summary', { p_org_id: org.id, p_from: range.from, p_to: range.to }),
    supabase.rpc('dashboard_trend', { p_org_id: org.id, p_months: 12 }),
    tradeReport(org.id, 'sales', 'party', range.from, range.to, org.slug),
    tradeReport(org.id, 'sales', 'product', range.from, range.to, org.slug),
    supabase
      .from('invoice_list')
      .select('id, kind, status, number, doc_date, party_name, grand_total')
      .eq('organization_id', org.id)
      .in('kind', ['sale', 'purchase'])
      .neq('status', 'draft')
      .order('posted_at', { ascending: false, nullsFirst: false })
      .limit(6),
    supabase
      .from('invoices')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', org.id),
  ]);
  if (summaryRes.error) throw new Error(summaryRes.error.message);
  const s = summaryRes.data as unknown as Summary;
  const trend: TrendPoint[] = (trendRes.data ?? []).map((t) => ({
    month: t.month,
    sales: t.sales,
    purchases: t.purchases,
    received: t.received,
  }));
  const fresh = (anyDocs.count ?? 0) === 0;
  const periodLabel = `${fmt.date(range.from)} – ${fmt.date(range.to)}`;

  const kpis = [
    {
      label: 'Sales',
      value: fmt.money(s.sales.value),
      sub: `${String(s.sales.count)} invoices · excl. tax`,
      icon: TrendingUp,
      href: `/${org.slug}/reports/sales`,
    },
    ...(s.canViewCost && s.grossProfit !== null
      ? [
          {
            label: 'Gross profit',
            value: fmt.money(s.grossProfit),
            sub: s.sales.value
              ? `${((s.grossProfit / s.sales.value) * 100).toFixed(1)}% margin`
              : '—',
            icon: Banknote,
            href: `/${org.slug}/reports/sales?group=product`,
          },
        ]
      : []),
    {
      label: 'Purchases',
      value: fmt.money(s.purchases.value),
      sub: `${String(s.purchases.count)} invoices · excl. tax`,
      icon: ShoppingCart,
      href: `/${org.slug}/reports/purchases`,
    },
    {
      label: 'Cash received',
      value: fmt.money(s.received),
      sub: `Paid out ${fmt.amount(s.paid)}`,
      icon: Wallet,
      href: `/${org.slug}/payments`,
    },
    {
      label: 'Receivables',
      value: fmt.money(s.receivables),
      sub:
        s.overdueReceivables > 0
          ? `${fmt.amount(s.overdueReceivables)} overdue (${String(s.overdueCount)})`
          : 'Nothing overdue',
      icon: HandCoins,
      href: `/${org.slug}/payments/aging`,
      warn: s.overdueReceivables > 0,
    },
    {
      label: 'Payables',
      value: fmt.money(s.payables),
      sub: s.overduePayables > 0 ? `${fmt.amount(s.overduePayables)} overdue` : 'Nothing overdue',
      icon: ReceiptText,
      href: `/${org.slug}/payments/aging?side=payment`,
    },
    ...(s.canViewCost && s.stockValue !== null
      ? [
          {
            label: 'Stock value',
            value: fmt.money(s.stockValue),
            sub: 'At average cost',
            icon: Boxes,
            href: `/${org.slug}/reports/stock`,
          },
        ]
      : []),
    {
      label: 'Low stock',
      value: String(s.lowStock),
      sub: 'At or below reorder level',
      icon: AlertTriangle,
      href: `/${org.slug}/products?low=1`,
      warn: s.lowStock > 0,
    },
  ];

  return (
    <>
      <PageHeader
        title={org.name}
        description={`${periodLabel} · signed in as ${ROLE_LABELS[role]}`}
        actions={
          can(role, 'sales.write') ? (
            <Button asChild>
              <Link href={`/${org.slug}/sales/new`}>
                <Plus /> New invoice
              </Link>
            </Button>
          ) : undefined
        }
      />
      <ReportFilters preset={range.preset} from={range.from} to={range.to} />

      {fresh && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Getting started</CardTitle>
            <CardDescription>
              Add your products and customers, then create your first invoice. Figures appear here
              as you post documents.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/${org.slug}/products`}>Products</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/${org.slug}/customers`}>Customers</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/${org.slug}/tax`}>Tax rules</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/${org.slug}/settings/members`}>Invite your team</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <section
        aria-label="Key figures"
        className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
      >
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className="group">
            <Card className="h-full gap-1 py-4 transition-colors group-hover:border-primary">
              <CardHeader className="flex flex-row items-center justify-between px-4">
                <CardDescription>{k.label}</CardDescription>
                <k.icon
                  className={
                    'warn' in k && k.warn ? 'size-4 text-warning' : 'size-4 text-muted-foreground'
                  }
                  aria-hidden
                />
              </CardHeader>
              <CardContent className="px-4">
                <p className="text-xl font-semibold tabular-nums sm:text-2xl">{k.value}</p>
                <p
                  className={
                    'warn' in k && k.warn
                      ? 'mt-0.5 text-xs text-warning'
                      : 'mt-0.5 text-xs text-muted-foreground'
                  }
                >
                  {k.sub}
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Sales and purchases</CardTitle>
            <CardDescription>Last 12 months</CardDescription>
          </CardHeader>
          <CardContent>
            <TrendChart data={trend} locale={org.locale} currency={org.currency_code} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent invoices</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1 text-sm">
            {(recent.data ?? []).length === 0 && (
              <p className="text-muted-foreground">No posted invoices yet.</p>
            )}
            {(recent.data ?? []).map((r) => (
              <Link
                key={r.id}
                href={`/${org.slug}/${r.kind === 'sale' ? 'sales' : 'purchases'}/${r.id}`}
                className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-accent"
              >
                <span className="min-w-0">
                  <span className="block truncate">{r.party_name}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {r.number} · {fmt.date(r.doc_date)}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="tabular-nums">{fmt.amount(r.grand_total)}</span>
                  <InvoiceStatusBadge status={r.status} kind={r.kind} />
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
        {[
          {
            title: 'Top customers',
            rows: topCustomers.rows.slice(0, 5),
            href: (k: unknown) => `/${org.slug}/customers/${String(k)}?tab=statement`,
            more: `/${org.slug}/reports/sales`,
          },
          {
            title: 'Top products',
            rows: topProducts.rows.slice(0, 5),
            href: (k: unknown) => `/${org.slug}/products/${String(k)}`,
            more: `/${org.slug}/reports/sales?group=product`,
          },
        ].map((b) => {
          const top = Math.max(1, ...b.rows.map((r) => Math.abs(Number(r.value))));
          return (
            <Card key={b.title}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>{b.title}</CardTitle>
                <Link href={b.more} className="text-xs text-primary hover:underline">
                  Full report
                </Link>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm">
                {b.rows.length === 0 && (
                  <p className="text-muted-foreground">No sales in this period.</p>
                )}
                {b.rows.map((r) => (
                  <div key={String(r.key)}>
                    <div className="flex justify-between gap-2">
                      <Link href={b.href(r.key)} className="truncate hover:underline">
                        {String(r.label)}
                      </Link>
                      <span className="shrink-0 tabular-nums">{fmt.amount(Number(r.value))}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
                      <div
                        className="h-1.5 rounded-full"
                        style={{
                          width: `${String(Math.max(2, (Math.abs(Number(r.value)) / top) * 100))}%`,
                          background: 'var(--series-1)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
