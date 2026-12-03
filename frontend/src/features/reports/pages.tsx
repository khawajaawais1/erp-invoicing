import Link from 'next/link';
import {
  BarChart3,
  Boxes,
  Factory,
  Truck,
  FileSpreadsheet,
  Landmark,
  Receipt,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/page-header';
import { param, uuidParam, type SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';
import { ReportFilters } from './components/report-filters';
import { ReportTable } from './components/report-table';
import { reportContext } from './context';
import {
  deliveriesReport,
  materialsConsumed,
  productionReport,
  salesTaxDetail,
  salesTaxSummary,
  slowMoving,
  stockMovement,
  stockValuation,
  tradeReport,
  TRADE_GROUPS,
  withholding,
  type TradeGroup,
} from './queries';

function qs(o: Record<string, string | null | undefined>) {
  return Object.entries(o)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v ?? '')}`)
    .join('&');
}

/** Heading that also prints: organization, report and period. */
function PrintHeader({ org, title, period }: { org: string; title: string; period: string }) {
  return (
    <div className="mb-4 hidden print:block">
      <div className="text-lg font-semibold">{org}</div>
      <div>{title}</div>
      <div className="text-xs text-muted-foreground">{period}</div>
    </div>
  );
}

function SubNav({
  items,
  current,
}: {
  items: { key: string; label: string; href: string }[];
  current: string;
}) {
  return (
    <nav aria-label="Report options" className="mb-4 flex flex-wrap gap-1 border-b print:hidden">
      {items.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? 'page' : undefined}
          className={cn(
            '-mb-px border-b-2 px-3 py-2 text-sm',
            t.key === current
              ? 'border-primary font-medium'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

const REPORTS = [
  {
    href: 'reports/sales-tax',
    icon: Landmark,
    title: 'Sales tax',
    text: 'Output and input tax by rate for your monthly return, with invoice-wise detail.',
  },
  {
    href: 'reports/sales',
    icon: TrendingUp,
    title: 'Sales',
    text: 'By customer, product, category, HS code or invoice — with gross profit.',
  },
  {
    href: 'reports/sales?group=product',
    icon: BarChart3,
    title: 'Profit by product',
    text: 'Revenue, cost at the time of sale and margin per product.',
  },
  {
    href: 'reports/purchases',
    icon: ShoppingCart,
    title: 'Purchases',
    text: 'By supplier, product, category or HS code.',
  },
  {
    href: 'reports/stock',
    icon: Boxes,
    title: 'Stock',
    text: 'Valuation as of any date, movement summary and slow-moving items.',
  },
  {
    href: 'reports/production',
    icon: Factory,
    title: 'Production',
    text: 'What was made and what it cost, and which materials were used where.',
  },
  {
    href: 'reports/deliveries',
    icon: Truck,
    title: 'Deliveries',
    text: 'Per vehicle: trips, litres delivered, per-litre levy, expenses and km.',
  },
  {
    href: 'reports/withholding',
    icon: Receipt,
    title: 'Tax withheld',
    text: 'Tax deducted by customers on receipts, to match against certificates.',
  },
  {
    href: 'payments/aging',
    icon: FileSpreadsheet,
    title: 'Aging',
    text: 'Receivables and payables by days overdue.',
  },
];

export function ReportsHubPage({ orgSlug }: { orgSlug: string }) {
  return (
    <>
      <PageHeader
        title="Reports"
        description="Every figure comes from posted documents. Export any report to Excel or print it."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((r) => (
          <Link key={r.title} href={`/${orgSlug}/${r.href}`} className="group">
            <Card className="h-full transition-colors group-hover:border-primary">
              <CardHeader>
                <r.icon className="mb-2 size-5 text-primary" aria-hidden />
                <CardTitle>{r.title}</CardTitle>
                <CardDescription>{r.text}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}

export async function TradeReportPage({
  orgSlug,
  sp,
  side,
}: {
  orgSlug: string;
  sp: SearchParams;
  side: 'sales' | 'purchases';
}) {
  const c = await reportContext(orgSlug, sp);
  const g = param(sp, 'group');
  const groups = Object.keys(TRADE_GROUPS) as TradeGroup[];
  const group: TradeGroup = groups.includes(g as TradeGroup) ? (g as TradeGroup) : 'party';
  const report = await tradeReport(c.org.id, side, group, c.range.from, c.range.to, c.org.slug);
  const base = `/${c.org.slug}/reports/${side}`;
  const keep = qs({ preset: param(sp, 'preset'), from: param(sp, 'from'), to: param(sp, 'to') });
  const period = `${c.fmt.date(c.range.from)} – ${c.fmt.date(c.range.to)}`;
  return (
    <>
      <PageHeader
        title={side === 'sales' ? 'Sales report' : 'Purchases report'}
        description={period}
      />
      <PrintHeader org={c.legalName} title={report.title} period={period} />
      <SubNav
        current={group}
        items={groups.map((k) => ({
          key: k,
          label:
            k === 'party'
              ? side === 'sales'
                ? 'Customers'
                : 'Suppliers'
              : {
                  product: 'Products',
                  category: 'Categories',
                  hs_code: 'HS codes',
                  invoice: 'Invoices',
                }[k],
          href: `${base}?${qs({ group: k })}${keep ? `&${keep}` : ''}`,
        }))}
      />
      <ReportFilters
        preset={c.range.preset}
        from={c.range.from}
        to={c.range.to}
        exportHref={`/api/export/report?${qs({ org: c.org.id, name: side, group, from: c.range.from, to: c.range.to })}`}
      />
      <ReportTable report={report} fmt={c.fmt} showCost={c.showCost} />
      {report.note && <p className="mt-3 text-xs text-muted-foreground">{report.note}</p>}
    </>
  );
}

export async function SalesTaxPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const c = await reportContext(orgSlug, sp);
  const detailSide = param(sp, 'detail') === 'purchases' ? 'purchases' : 'sales';
  const [summary, detail] = await Promise.all([
    salesTaxSummary(c.org.id, c.range.from, c.range.to),
    salesTaxDetail(c.org.id, detailSide, c.range.from, c.range.to),
  ]);
  const period = `${c.fmt.date(c.range.from)} – ${c.fmt.date(c.range.to)}`;
  const sum = (side: string, pred: (code: string, treatment: string) => boolean) =>
    summary
      .filter((r) => r.side === side && pred(r.code, r.treatment))
      .reduce((s, r) => s + r.tax, 0);
  const outputST = sum('output', (code, t) => code === 'ST' && t !== 'withheld');
  const inputST = sum('input', (code, t) => code === 'ST' && t !== 'withheld');
  const rate = (r: (typeof summary)[number]) =>
    r.rate !== null
      ? `${String(r.rate)}%`
      : r.amount_per_unit !== null
        ? `${c.fmt.amount(r.amount_per_unit)}/unit`
        : '—';
  const keep = qs({ preset: param(sp, 'preset'), from: param(sp, 'from'), to: param(sp, 'to') });
  return (
    <>
      <PageHeader title="Sales tax report" description={period} />
      <PrintHeader org={c.legalName} title="Sales tax report" period={period} />
      <ReportFilters
        preset={c.range.preset}
        from={c.range.from}
        to={c.range.to}
        exportHref={`/api/export/report?${qs({ org: c.org.id, name: `sales-tax-${detailSide}`, from: c.range.from, to: c.range.to })}`}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Output sales tax (on sales)', v: outputST },
          { label: 'Input sales tax (on purchases)', v: inputST },
          {
            label:
              outputST - inputST >= 0
                ? 'Net sales tax payable'
                : 'Net carried forward (refundable)',
            v: Math.abs(outputST - inputST),
          },
        ].map((k) => (
          <Card key={k.label} className="gap-1 py-4">
            <CardHeader className="px-4">
              <CardDescription>{k.label}</CardDescription>
            </CardHeader>
            <CardContent className="px-4 text-2xl font-semibold tabular-nums">
              {c.fmt.money(k.v)}
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Summary by tax and rate</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto px-0 sm:px-6">
          <table className="w-full text-sm" aria-label="Sales tax summary">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="px-2 py-2 font-medium">Side</th>
                <th className="px-2 py-2 font-medium">Tax</th>
                <th className="px-2 py-2 font-medium">Rate</th>
                <th className="px-2 py-2 text-right font-medium">Documents</th>
                <th className="px-2 py-2 text-right font-medium">Value excl. tax</th>
                <th className="px-2 py-2 text-right font-medium">Tax</th>
              </tr>
            </thead>
            <tbody>
              {summary.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-2 py-8 text-center text-muted-foreground">
                    No taxed documents in this period.
                  </td>
                </tr>
              )}
              {summary.map((r) => (
                <tr
                  key={`${r.side}${r.code}${String(r.rate)}${String(r.amount_per_unit)}${r.treatment}`}
                  className="border-b last:border-0"
                >
                  <td className="px-2 py-2">
                    {r.side === 'output' ? 'Output (sales)' : 'Input (purchases)'}
                  </td>
                  <td className="px-2 py-2">
                    {r.name}
                    {r.treatment === 'withheld' ? ' (withheld)' : ''}
                  </td>
                  <td className="px-2 py-2">{rate(r)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{r.doc_count}</td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {c.fmt.amount(r.taxable_value)}
                  </td>
                  <td className="px-2 py-2 text-right font-medium tabular-nums">
                    {c.fmt.amount(r.tax)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <SubNav
        current={detailSide}
        items={[
          {
            key: 'sales',
            label: 'Sales detail',
            href: `/${c.org.slug}/reports/sales-tax?${qs({ detail: 'sales' })}${keep ? `&${keep}` : ''}`,
          },
          {
            key: 'purchases',
            label: 'Purchases detail',
            href: `/${c.org.slug}/reports/sales-tax?${qs({ detail: 'purchases' })}${keep ? `&${keep}` : ''}`,
          },
        ]}
      />
      <ReportTable report={detail} fmt={c.fmt} showCost={c.showCost} />
      <p className="mt-3 text-xs text-muted-foreground">
        Credit and debit notes appear as negative lines in the month they were issued. Check figures
        with your tax adviser before filing.
      </p>
    </>
  );
}

export async function StockReportPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const c = await reportContext(orgSlug, sp);
  const v = param(sp, 'view');
  const view = v === 'movement' || v === 'slow' ? v : 'valuation';
  const supabase = await createClient();
  const { data: warehouses } = await supabase
    .from('warehouses')
    .select('id, name')
    .eq('organization_id', c.org.id)
    .is('archived_at', null)
    .order('name');
  const wh = uuidParam(sp, 'warehouse') ?? null;
  const asOfRaw = param(sp, 'asOf');
  const asOf = asOfRaw && /^\d{4}-\d{2}-\d{2}$/.test(asOfRaw) ? asOfRaw : c.today;
  const daysRaw = Number(param(sp, 'days') ?? 90);
  const days = [30, 60, 90, 180, 365].includes(daysRaw) ? daysRaw : 90;
  const report =
    view === 'valuation'
      ? await stockValuation(c.org.id, asOf, wh, c.org.slug)
      : view === 'movement'
        ? await stockMovement(c.org.id, c.range.from, c.range.to, wh, c.org.slug)
        : await slowMoving(c.org.id, days, c.org.slug);
  const whSelect = {
    param: 'warehouse',
    label: 'Warehouse',
    value: wh ?? '',
    options: [
      { value: '', label: 'All warehouses' },
      ...(warehouses ?? []).map((w) => ({ value: w.id, label: w.name })),
    ],
  };
  const exportHref = `/api/export/report?${qs({
    org: c.org.id,
    name: `stock-${view}`,
    asOf,
    from: c.range.from,
    to: c.range.to,
    warehouse: wh,
    days: String(days),
  })}`;
  const period =
    view === 'valuation'
      ? `As of ${c.fmt.date(asOf)}`
      : view === 'movement'
        ? `${c.fmt.date(c.range.from)} – ${c.fmt.date(c.range.to)}`
        : `As of ${c.fmt.date(c.today)}`;
  return (
    <>
      <PageHeader title="Stock reports" description={period} />
      <PrintHeader org={c.legalName} title={report.title} period={period} />
      <SubNav
        current={view}
        items={[
          { key: 'valuation', label: 'Valuation', href: `/${c.org.slug}/reports/stock` },
          {
            key: 'movement',
            label: 'Movement',
            href: `/${c.org.slug}/reports/stock?view=movement`,
          },
          { key: 'slow', label: 'Slow-moving', href: `/${c.org.slug}/reports/stock?view=slow` },
        ]}
      />
      {view === 'valuation' && (
        <ReportFilters mode="asof" from={asOf} extras={[whSelect]} exportHref={exportHref} />
      )}
      {view === 'movement' && (
        <ReportFilters
          preset={c.range.preset}
          from={c.range.from}
          to={c.range.to}
          extras={[whSelect]}
          exportHref={exportHref}
        />
      )}
      {view === 'slow' && (
        <ReportFilters
          mode="none"
          extras={[
            {
              param: 'days',
              label: 'No sale for',
              value: String(days),
              options: [30, 60, 90, 180, 365].map((d) => ({
                value: String(d),
                label: `${String(d)}+ days`,
              })),
            },
          ]}
          exportHref={exportHref}
        />
      )}
      <ReportTable report={report} fmt={c.fmt} showCost={c.showCost} />
      {report.note && <p className="mt-3 text-xs text-muted-foreground">{report.note}</p>}
    </>
  );
}

export async function WithholdingPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const c = await reportContext(orgSlug, sp);
  const side = param(sp, 'side') === 'payment' ? 'payment' : 'receipt';
  const report = await withholding(c.org.id, c.range.from, c.range.to, side, c.org.slug);
  const period = `${c.fmt.date(c.range.from)} – ${c.fmt.date(c.range.to)}`;
  return (
    <>
      <PageHeader title="Tax withheld" description={period} />
      <PrintHeader org={c.legalName} title={report.title} period={period} />
      <ReportFilters
        preset={c.range.preset}
        from={c.range.from}
        to={c.range.to}
        extras={[
          {
            param: 'side',
            label: 'Show',
            value: side,
            options: [
              { value: 'receipt', label: 'Withheld by customers' },
              { value: 'payment', label: 'Withheld from suppliers' },
            ],
          },
        ]}
        exportHref={`/api/export/report?${qs({ org: c.org.id, name: `withholding-${side}`, from: c.range.from, to: c.range.to })}`}
      />
      <ReportTable report={report} fmt={c.fmt} showCost={c.showCost} />
    </>
  );
}

export async function ProductionReportPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const c = await reportContext(orgSlug, sp);
  const view = param(sp, 'view') === 'materials' ? 'materials' : 'products';
  const report =
    view === 'materials'
      ? await materialsConsumed(c.org.id, c.range.from, c.range.to, c.org.slug)
      : await productionReport(c.org.id, c.range.from, c.range.to, c.org.slug);
  const base = `/${c.org.slug}/reports/production`;
  const keep = qs({ preset: param(sp, 'preset'), from: param(sp, 'from'), to: param(sp, 'to') });
  const period = `${c.fmt.date(c.range.from)} – ${c.fmt.date(c.range.to)}`;
  return (
    <>
      <PageHeader title="Production report" description={period} />
      <PrintHeader org={c.legalName} title={report.title} period={period} />
      <SubNav
        current={view}
        items={[
          { key: 'products', label: 'Products made', href: `${base}${keep ? `?${keep}` : ''}` },
          {
            key: 'materials',
            label: 'Materials consumed',
            href: `${base}?view=materials${keep ? `&${keep}` : ''}`,
          },
        ]}
      />
      <ReportFilters
        preset={c.range.preset}
        from={c.range.from}
        to={c.range.to}
        exportHref={`/api/export/report?${qs({ org: c.org.id, name: view === 'materials' ? 'materials-consumed' : 'production', from: c.range.from, to: c.range.to })}`}
      />
      <ReportTable report={report} fmt={c.fmt} showCost={c.showCost} />
      {report.note && <p className="mt-3 text-xs text-muted-foreground">{report.note}</p>}
    </>
  );
}

export async function DeliveriesReportPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const c = await reportContext(orgSlug, sp);
  const report = await deliveriesReport(c.org.id, c.range.from, c.range.to, c.org.slug);
  const period = `${c.fmt.date(c.range.from)} – ${c.fmt.date(c.range.to)}`;
  return (
    <>
      <PageHeader title="Deliveries report" description={period} />
      <PrintHeader org={c.legalName} title={report.title} period={period} />
      <ReportFilters
        preset={c.range.preset}
        from={c.range.from}
        to={c.range.to}
        exportHref={`/api/export/report?${qs({ org: c.org.id, name: 'deliveries', from: c.range.from, to: c.range.to })}`}
      />
      <ReportTable report={report} fmt={c.fmt} showCost={c.showCost} />
      {report.note && <p className="mt-3 text-xs text-muted-foreground">{report.note}</p>}
    </>
  );
}
