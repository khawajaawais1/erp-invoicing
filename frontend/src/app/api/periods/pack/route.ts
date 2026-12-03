import type { NextRequest } from 'next/server';
import { PAYMENT_METHOD_LABELS } from '@erp/shared';
import { workbookResponse, type Cell, type Sheet } from '@/lib/export';
import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import {
  canViewCost,
  salesTaxDetail,
  stockValuation,
  tradeReport,
  type ReportResult,
} from '@/features/reports/queries';

const UUID = /^[0-9a-f-]{36}$/i;

/** GET /api/periods/pack?org=&month=YYYY-MM-01 — one workbook with everything for a month, as the signed-in user. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const org = q.get('org') ?? '';
  const month = q.get('month') ?? '';
  if (!UUID.test(org) || !/^\d{4}-\d{2}-01$/.test(month))
    return new Response('Not found', { status: 404 });

  const supabase = await createClient();
  const [{ data: role }, { data: o }] = await Promise.all([
    supabase.rpc('current_org_role', { p_org_id: org }),
    supabase
      .from('organizations')
      .select('slug, name, legal_name, ntn')
      .eq('id', org)
      .maybeSingle(),
  ]);
  if (!role || !o) return new Response('Not found', { status: 404 });

  const [y, m] = month.split('-').map(Number) as [number, number];
  const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);

  try {
    const showCost = await canViewCost(org);
    const [overview, stDetailS, stDetailP, sales, purchases, pays, stock] = await Promise.all([
      supabase.rpc('period_overview', { p_org_id: org, p_months: 120 }),
      salesTaxDetail(org, 'sales', month, to),
      salesTaxDetail(org, 'purchases', month, to),
      tradeReport(org, 'sales', 'party', month, to, o.slug),
      tradeReport(org, 'purchases', 'party', month, to, o.slug),
      supabase
        .from('payment_list')
        .select(
          'number, payment_date, direction, party_name, method, reference, amount, withheld_amount, allocated_total, unallocated, invoice_numbers, status',
        )
        .eq('organization_id', org)
        .gte('payment_date', month)
        .lte('payment_date', to)
        .order('payment_date'),
      stockValuation(org, to, null, o.slug),
    ]);
    if (overview.error) throw new Error(overview.error.message);
    if (pays.error) throw new Error(pays.error.message);
    // RPC row types are generated as non-null; closed_at / closed_by_name are null for open months.
    const p:
      | {
          status: string;
          closed_at: string | null;
          closed_by_name: string | null;
          figures: unknown;
        }
      | undefined = overview.data.find((r) => r.period_month === month);
    const f = (p?.figures ?? {}) as Record<string, number>;

    const toSheet = (name: string, r: ReportResult): Sheet => {
      const cols = r.columns.filter((c) => showCost || !c.cost);
      return {
        name,
        headers: cols.map((c) => c.label),
        rows: r.rows.map((row) => cols.map((c) => row[c.key])),
      };
    };
    const summary: Sheet = {
      name: 'Summary',
      headers: ['Item', 'Value'],
      rows: [
        ['Organization', o.legal_name ?? o.name],
        ['NTN', o.ntn],
        ['Month', month.slice(0, 7)],
        [
          'Status',
          p?.status === 'closed'
            ? `Closed ${p.closed_at?.slice(0, 10) ?? ''} by ${p.closed_by_name ?? ''}`
            : 'Open',
        ],
        ['Sales (excl. tax, net of returns)', f.sales ?? 0],
        ['Purchases (excl. tax, net of returns)', f.purchases ?? 0],
        ['Tax on sales', f.salesTax ?? 0],
        ['Tax on purchases', f.purchaseTax ?? 0],
        ['Received (incl. tax withheld)', f.received ?? 0],
        ['Paid (incl. tax withheld)', f.paid ?? 0],
        ['Posted documents', f.documents ?? 0],
        ['Drafts dated in the month', f.drafts ?? 0],
        ...(showCost ? ([['Stock value at month end', f.stockValue ?? 0]] satisfies Cell[][]) : []),
      ],
    };
    const payments: Sheet = {
      name: 'Receipts & payments',
      headers: [
        'Number',
        'Date',
        'Type',
        'Party',
        'Method',
        'Reference',
        'Amount',
        'Tax withheld',
        'Allocated',
        'On account',
        'Invoices',
        'Status',
      ],
      rows: pays.data.map((r) => [
        r.number,
        r.payment_date,
        r.direction === 'receipt' ? 'Receipt' : 'Payment',
        r.party_name,
        PAYMENT_METHOD_LABELS[r.method],
        r.reference,
        r.amount,
        r.withheld_amount,
        r.allocated_total,
        r.unallocated,
        r.invoice_numbers,
        r.status === 'void' ? 'Void' : 'Active',
      ]),
    };
    return await workbookResponse(`${o.slug}-records-${month.slice(0, 7)}`, [
      summary,
      toSheet('Sales tax - sales', stDetailS),
      toSheet('Sales tax - purchases', stDetailP),
      toSheet('Sales by customer', sales),
      toSheet('Purchases by supplier', purchases),
      payments,
      toSheet('Stock at month end', stock),
    ]);
  } catch (e) {
    logger.error('periods.pack.failed', {
      month,
      error: e instanceof Error ? e.message : String(e),
    });
    return new Response('Export failed', { status: 500 });
  }
}
