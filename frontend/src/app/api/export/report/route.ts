import type { NextRequest } from 'next/server';
import { fileResponse, type Cell } from '@/lib/export';
import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { resolveRange } from '@/features/reports/period';
import {
  canViewCost,
  deliveriesReport,
  materialsConsumed,
  productionReport,
  salesTaxDetail,
  slowMoving,
  stockMovement,
  stockValuation,
  tradeReport,
  TRADE_GROUPS,
  withholding,
  type ReportResult,
  type TradeGroup,
} from '@/features/reports/queries';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * GET /api/export/report?org=&name=<report>&format=csv|xlsx&<report params>
 * Same SQL as the report pages, run as the signed-in user; cost columns drop out for roles without cost access.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const org = q.get('org') ?? '';
  const name = q.get('name') ?? '';
  const format = q.get('format') === 'csv' ? 'csv' : 'xlsx';
  if (!UUID.test(org)) return new Response('Not found', { status: 404 });

  const supabase = await createClient();
  const [{ data: role }, { data: o }] = await Promise.all([
    supabase.rpc('current_org_role', { p_org_id: org }),
    supabase
      .from('organizations')
      .select('slug, timezone, fiscal_year_start_month')
      .eq('id', org)
      .maybeSingle(),
  ]);
  if (!role || !o) return new Response('Not found', { status: 404 });

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: o.timezone }).format(new Date());
  const range = resolveRange(
    {
      preset: q.get('preset') ?? undefined,
      from: q.get('from') ?? undefined,
      to: q.get('to') ?? undefined,
    },
    today,
    o.fiscal_year_start_month,
  );
  const wh = UUID.test(q.get('warehouse') ?? '') ? q.get('warehouse') : null;
  const asOf = DATE.test(q.get('asOf') ?? '') ? (q.get('asOf') ?? today) : today;

  try {
    let report: ReportResult;
    if (name === 'sales' || name === 'purchases') {
      const g = q.get('group') as TradeGroup | null;
      report = await tradeReport(
        org,
        name,
        g && g in TRADE_GROUPS ? g : 'party',
        range.from,
        range.to,
        o.slug,
      );
    } else if (name === 'sales-tax-sales' || name === 'sales-tax-purchases') {
      report = await salesTaxDetail(
        org,
        name === 'sales-tax-sales' ? 'sales' : 'purchases',
        range.from,
        range.to,
      );
    } else if (name === 'stock-valuation') {
      report = await stockValuation(org, asOf, wh, o.slug);
    } else if (name === 'stock-movement') {
      report = await stockMovement(org, range.from, range.to, wh, o.slug);
    } else if (name === 'stock-slow') {
      const d = Number(q.get('days') ?? 90);
      report = await slowMoving(org, [30, 60, 90, 180, 365].includes(d) ? d : 90, o.slug);
    } else if (name === 'deliveries') {
      report = await deliveriesReport(org, range.from, range.to, o.slug);
    } else if (name === 'production') {
      report = await productionReport(org, range.from, range.to, o.slug);
    } else if (name === 'materials-consumed') {
      report = await materialsConsumed(org, range.from, range.to, o.slug);
    } else if (name === 'withholding-receipt' || name === 'withholding-payment') {
      report = await withholding(
        org,
        range.from,
        range.to,
        name === 'withholding-receipt' ? 'receipt' : 'payment',
        o.slug,
      );
    } else {
      return new Response('Not found', { status: 404 });
    }
    const showCost = await canViewCost(org);
    const cols = report.columns.filter((c) => showCost || !c.cost);
    const rows: Cell[][] = report.rows.map((r) => cols.map((c) => r[c.key]));
    const file = `${name}-${name.startsWith('stock-valuation') ? asOf : `${range.from}_${range.to}`}`;
    return await fileResponse(
      format,
      file,
      cols.map((c) => c.label),
      rows,
    );
  } catch (e) {
    logger.error('report.export.failed', {
      name,
      error: e instanceof Error ? e.message : String(e),
    });
    return new Response('Export failed', { status: 500 });
  }
}
