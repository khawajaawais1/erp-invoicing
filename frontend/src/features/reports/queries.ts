import 'server-only';
import { createClient } from '@/lib/supabase/server';

/** Column kinds drive formatting on screen and number types in Excel. */
export type ColKind = 'text' | 'mono' | 'date' | 'money' | 'qty' | 'pct' | 'int';
export interface Col {
  key: string;
  label: string;
  kind: ColKind;
  /** Summed in the totals row. */
  total?: boolean;
  /** Hidden when the user cannot see cost. */
  cost?: boolean;
}
export interface ReportResult {
  title: string;
  columns: Col[];
  rows: Record<string, string | number | boolean | null>[];
  /** Link target for a row's first column. */
  href?: (row: Record<string, unknown>) => string | null;
  note?: string;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T[]> {
  const supabase = await createClient();
  // Report RPCs are typed in database.ts; a single generic caller keeps the specs compact.
  const { data, error } = await (
    supabase.rpc as unknown as (
      f: string,
      a: Record<string, unknown>,
    ) => Promise<{ data: T[] | null; error: { message: string } | null }>
  )(fn, args);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export const TRADE_GROUPS = {
  party: 'Customer / supplier',
  product: 'Product',
  category: 'Category',
  hs_code: 'HS code',
  invoice: 'Invoice',
} as const;
export type TradeGroup = keyof typeof TRADE_GROUPS;

export async function tradeReport(
  org: string,
  side: 'sales' | 'purchases',
  group: TradeGroup,
  from: string,
  to: string,
  slug: string,
): Promise<ReportResult> {
  const rows = await rpc<Record<string, string | number | null>>('report_trade', {
    p_org_id: org,
    p_side: side,
    p_from: from,
    p_to: to,
    p_group: group,
  });
  const partyLabel = side === 'sales' ? 'Customer' : 'Supplier';
  const first: Col[] =
    group === 'invoice'
      ? [
          { key: 'label', label: 'Document', kind: 'mono' },
          { key: 'sub', label: `${partyLabel} · date`, kind: 'text' },
        ]
      : group === 'party'
        ? [
            { key: 'label', label: partyLabel, kind: 'text' },
            { key: 'sub', label: 'NTN / CNIC', kind: 'mono' },
          ]
        : group === 'product'
          ? [
              { key: 'label', label: 'Product', kind: 'text' },
              { key: 'sub', label: 'SKU', kind: 'mono' },
              { key: 'qty', label: 'Qty', kind: 'qty', total: false },
              { key: 'unit', label: 'Unit', kind: 'text' },
            ]
          : [
              {
                key: 'label',
                label: TRADE_GROUPS[group],
                kind: group === 'hs_code' ? 'mono' : 'text',
              },
            ];
  const columns: Col[] = [
    ...first,
    ...(group === 'invoice'
      ? []
      : [{ key: 'doc_count', label: 'Documents', kind: 'int' as const }]),
    { key: 'value', label: 'Value excl. tax', kind: 'money', total: true },
    { key: 'tax', label: 'Tax', kind: 'money', total: true },
    { key: 'total', label: 'Total', kind: 'money', total: true },
    ...(side === 'sales'
      ? ([
          { key: 'cost', label: 'Cost', kind: 'money', total: true, cost: true },
          { key: 'profit', label: 'Gross profit', kind: 'money', total: true, cost: true },
          { key: 'margin', label: 'Margin %', kind: 'pct', cost: true },
        ] satisfies Col[])
      : []),
  ];
  return {
    title: `${side === 'sales' ? 'Sales' : 'Purchases'} by ${TRADE_GROUPS[group].toLowerCase()}`,
    columns,
    rows,
    href: (r) =>
      group === 'invoice'
        ? `/${slug}/${side === 'sales' ? 'sales' : 'purchases'}/${String(r.key)}`
        : group === 'party'
          ? `/${slug}/${side === 'sales' ? 'customers' : 'suppliers'}/${String(r.key)}?tab=statement`
          : group === 'product'
            ? `/${slug}/products/${String(r.key)}`
            : null,
    note: 'Returns are netted: credit notes reduce sales, debit notes reduce purchases. Profit uses the stock cost at the time of each sale.',
  };
}

export async function salesTaxSummary(org: string, from: string, to: string) {
  return rpc<{
    side: 'output' | 'input';
    code: string;
    name: string;
    treatment: string;
    rate: number | null;
    amount_per_unit: number | null;
    taxable_value: number;
    tax: number;
    doc_count: number;
  }>('report_sales_tax_summary', { p_org_id: org, p_from: from, p_to: to });
}

export async function salesTaxDetail(
  org: string,
  side: 'sales' | 'purchases',
  from: string,
  to: string,
): Promise<ReportResult> {
  const raw = await rpc<Record<string, string | number | boolean | null>>(
    'report_sales_tax_detail',
    {
      p_org_id: org,
      p_side: side,
      p_from: from,
      p_to: to,
    },
  );
  const rows = raw.map((r) => ({ ...r, tax_id: r.party_ntn ?? r.party_cnic ?? null }));
  return {
    title: `Sales tax detail — ${side}`,
    columns: [
      { key: 'doc_date', label: 'Date', kind: 'date' },
      { key: 'number', label: 'Document', kind: 'mono' },
      { key: 'party_name', label: side === 'sales' ? 'Buyer' : 'Supplier', kind: 'text' },
      { key: 'tax_id', label: 'NTN / CNIC', kind: 'mono' },
      { key: 'hs_code', label: 'HS code', kind: 'mono' },
      { key: 'product_name', label: 'Description', kind: 'text' },
      { key: 'qty', label: 'Qty', kind: 'qty' },
      { key: 'unit', label: 'Unit', kind: 'text' },
      { key: 'value', label: 'Value excl. tax', kind: 'money', total: true },
      { key: 'st_rate', label: 'ST %', kind: 'pct' },
      { key: 'sales_tax', label: 'Sales tax', kind: 'money', total: true },
      { key: 'further_tax', label: 'Further tax', kind: 'money', total: true },
      { key: 'other_tax', label: 'Other taxes', kind: 'money', total: true },
      { key: 'withheld', label: 'Withheld', kind: 'money', total: true },
      { key: 'total', label: 'Total', kind: 'money', total: true },
      { key: 'fbr_invoice_number', label: 'FBR no.', kind: 'mono' },
    ],
    rows,
  };
}

export async function stockValuation(
  org: string,
  asOf: string,
  warehouse: string | null,
  slug: string,
): Promise<ReportResult> {
  const rows = await rpc<Record<string, string | number | null>>('report_stock_valuation', {
    p_org_id: org,
    p_as_of: asOf,
    ...(warehouse && { p_warehouse_id: warehouse }),
  });
  return {
    title: `Stock valuation as of ${asOf}`,
    columns: [
      { key: 'sku', label: 'SKU', kind: 'mono' },
      { key: 'name', label: 'Product', kind: 'text' },
      { key: 'category', label: 'Category', kind: 'text' },
      { key: 'qty', label: 'Qty', kind: 'qty' },
      { key: 'unit', label: 'Unit', kind: 'text' },
      { key: 'avg_cost', label: 'Average cost', kind: 'money', cost: true },
      { key: 'value', label: 'Value', kind: 'money', total: true, cost: true },
    ],
    rows,
    href: (r) => `/${slug}/products/${String(r.product_id)}`,
    note: 'Quantities and values come from the stock ledger up to the end of the selected day.',
  };
}

export async function stockMovement(
  org: string,
  from: string,
  to: string,
  warehouse: string | null,
  slug: string,
): Promise<ReportResult> {
  const rows = await rpc<Record<string, string | number | null>>('report_stock_movement', {
    p_org_id: org,
    p_from: from,
    p_to: to,
    ...(warehouse && { p_warehouse_id: warehouse }),
  });
  return {
    title: 'Stock movement',
    columns: [
      { key: 'sku', label: 'SKU', kind: 'mono' },
      { key: 'name', label: 'Product', kind: 'text' },
      { key: 'unit', label: 'Unit', kind: 'text' },
      { key: 'opening', label: 'Opening', kind: 'qty' },
      { key: 'qty_in', label: 'In', kind: 'qty' },
      { key: 'qty_out', label: 'Out', kind: 'qty' },
      { key: 'closing', label: 'Closing', kind: 'qty' },
      { key: 'closing_value', label: 'Closing value', kind: 'money', total: true, cost: true },
    ],
    rows,
    href: (r) => `/${slug}/products/${String(r.product_id)}`,
  };
}

export async function slowMoving(org: string, days: number, slug: string): Promise<ReportResult> {
  const rows = await rpc<Record<string, string | number | null>>('report_slow_moving', {
    p_org_id: org,
    p_days: days,
  });
  return {
    title: `No sales for ${String(days)}+ days`,
    columns: [
      { key: 'sku', label: 'SKU', kind: 'mono' },
      { key: 'name', label: 'Product', kind: 'text' },
      { key: 'qty', label: 'In stock', kind: 'qty' },
      { key: 'unit', label: 'Unit', kind: 'text' },
      { key: 'value', label: 'Value', kind: 'money', total: true, cost: true },
      { key: 'last_sale', label: 'Last sale', kind: 'date' },
      { key: 'days_since', label: 'Days', kind: 'int' },
    ],
    rows,
    href: (r) => `/${slug}/products/${String(r.product_id)}`,
  };
}

export async function withholding(
  org: string,
  from: string,
  to: string,
  direction: 'receipt' | 'payment',
  slug: string,
): Promise<ReportResult> {
  const rows = await rpc<Record<string, string | number | null>>('report_withholding', {
    p_org_id: org,
    p_from: from,
    p_to: to,
    p_direction: direction,
  });
  return {
    title: direction === 'receipt' ? 'Tax withheld by customers' : 'Tax withheld from suppliers',
    columns: [
      { key: 'number', label: 'Document', kind: 'mono' },
      { key: 'payment_date', label: 'Date', kind: 'date' },
      { key: 'party_name', label: direction === 'receipt' ? 'Customer' : 'Supplier', kind: 'text' },
      { key: 'party_ntn', label: 'NTN / CNIC', kind: 'mono' },
      { key: 'reference', label: 'Reference', kind: 'text' },
      { key: 'amount', label: 'Cash', kind: 'money', total: true },
      { key: 'withheld', label: 'Tax withheld', kind: 'money', total: true },
    ],
    rows,
    href: (r) => `/${slug}/payments/${String(r.payment_id)}`,
  };
}

export async function productionReport(
  org: string,
  from: string,
  to: string,
  slug: string,
): Promise<ReportResult> {
  const rows = await rpc<Record<string, string | number | null>>('report_production', {
    p_org_id: org,
    p_from: from,
    p_to: to,
  });
  return {
    title: 'Production by product',
    columns: [
      { key: 'sku', label: 'SKU', kind: 'mono' },
      { key: 'name', label: 'Product', kind: 'text' },
      { key: 'orders', label: 'Orders', kind: 'int', total: true },
      { key: 'qty', label: 'Made', kind: 'qty' },
      { key: 'unit', label: 'Unit', kind: 'text' },
      { key: 'material_cost', label: 'Materials', kind: 'money', total: true, cost: true },
      { key: 'extra_cost', label: 'Extra costs', kind: 'money', total: true, cost: true },
      { key: 'total_cost', label: 'Total cost', kind: 'money', total: true, cost: true },
      { key: 'avg_unit_cost', label: 'Cost per unit', kind: 'money', cost: true },
    ],
    rows,
    href: (r) => `/${slug}/products/${String(r.product_id)}`,
    note: 'Completed production orders dated in the period. Reversed orders are left out.',
  };
}

export async function materialsConsumed(
  org: string,
  from: string,
  to: string,
  slug: string,
): Promise<ReportResult> {
  const rows = await rpc<Record<string, string | number | null>>('report_materials_consumed', {
    p_org_id: org,
    p_from: from,
    p_to: to,
  });
  return {
    title: 'Materials consumed',
    columns: [
      { key: 'sku', label: 'SKU', kind: 'mono' },
      { key: 'name', label: 'Material', kind: 'text' },
      { key: 'qty', label: 'Used', kind: 'qty' },
      { key: 'unit', label: 'Unit', kind: 'text' },
      { key: 'cost', label: 'Cost', kind: 'money', total: true, cost: true },
      { key: 'used_in', label: 'Used in', kind: 'text' },
      { key: 'orders', label: 'Orders', kind: 'int' },
    ],
    rows,
    href: (r) => `/${slug}/products/${String(r.product_id)}?tab=manufacturing`,
    note: 'Materials taken out of stock by completed production orders dated in the period.',
  };
}

export async function deliveriesReport(
  org: string,
  from: string,
  to: string,
  slug: string,
): Promise<ReportResult> {
  const rows = await rpc<Record<string, string | number | null>>('report_deliveries', {
    p_org_id: org,
    p_from: from,
    p_to: to,
  });
  return {
    title: 'Deliveries by vehicle',
    columns: [
      { key: 'registration_no', label: 'Vehicle', kind: 'mono' },
      { key: 'trips', label: 'Trips', kind: 'int', total: true },
      { key: 'invoices', label: 'Delivered', kind: 'int', total: true },
      { key: 'failed', label: 'Not delivered', kind: 'int', total: true },
      { key: 'liters', label: 'Litres', kind: 'qty', total: true },
      { key: 'kg', label: 'Kg', kind: 'qty', total: true },
      { key: 'invoice_value', label: 'Invoice value', kind: 'money', total: true },
      { key: 'per_unit_levy', label: 'Per-litre levy', kind: 'money', total: true },
      { key: 'distance_km', label: 'Km', kind: 'qty', total: true },
      { key: 'expenses', label: 'Expenses', kind: 'money', total: true, cost: true },
      { key: 'expense_per_liter', label: 'Expense / litre', kind: 'money', cost: true },
    ],
    rows,
    href: (r) => `/${slug}/logistics/trips?vehicle=${String(r.vehicle_id)}&status=completed`,
    note: 'Completed trips dated in the period. Litres, value and levy count delivered invoices only; per-litre levy is every fixed-per-unit tax on them (e.g. petroleum levy).',
  };
}

export async function canViewCost(org: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc('report_can_view_cost', { p_org_id: org });
  return data === true;
}
