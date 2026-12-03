import 'server-only';
import { INVOICE_STATUSES, type InvoiceKind } from '@erp/shared';
import { createClient } from '@/lib/supabase/server';
import {
  ilikeTerm,
  param,
  parseListQuery,
  rangeOf,
  uuidParam,
  type SearchParams,
} from '@/lib/list';

/** Every invoice_lines column clients may read (unit_cost is not granted: cost of goods). */
const INVOICE_LINE_COLUMNS =
  'id, organization_id, invoice_id, line_no, product_id, unit_id, description, qty, unit_factor, qty_base, rate, discount, value, tax_total, withheld_total, line_total, unit_code, hs_code, uom_code, product_name, product_sku, original_line_id, created_at, updated_at, created_by, updated_by';

export const INVOICE_SORTS = [
  'doc_date',
  'number',
  'party_name',
  'grand_total',
  'balance',
  'due_date',
] as const;

/** Invoice list (shared by pages and exports). */
export async function invoiceListQuery(
  organizationId: string,
  kind: InvoiceKind,
  sp: SearchParams,
  opts: { paged: boolean; limit?: number },
) {
  const supabase = await createClient();
  const q = parseListQuery(sp, INVOICE_SORTS, 'doc_date');
  const dir = param(sp, 'dir') ? q.dir : 'desc';
  const status = param(sp, 'state');
  const from = param(sp, 'from');
  const to = param(sp, 'to');
  const party = uuidParam(sp, 'party');
  let query = supabase
    .from('invoice_list')
    .select('*', { count: 'exact' })
    .eq('organization_id', organizationId)
    .eq('kind', kind);
  if (status === 'overdue') query = query.eq('is_overdue', true);
  else if (status && (INVOICE_STATUSES as readonly string[]).includes(status)) {
    query = query.eq('status', status as (typeof INVOICE_STATUSES)[number]);
  }
  if (party) query = query.eq('party_id', party);
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) query = query.gte('doc_date', from);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) query = query.lte('doc_date', to);
  if (q.q) {
    const t = ilikeTerm(q.q);
    query = query.or(`number.ilike.${t},party_name.ilike.${t},supplier_reference.ilike.${t}`);
  }
  query = query
    .order(q.sort, { ascending: dir === 'asc', nullsFirst: false })
    .order('created_at', { ascending: false });
  if (opts.paged) {
    const [f, t] = rangeOf(q);
    query = query.range(f, t);
  } else {
    query = query.limit(opts.limit ?? 10_000);
  }
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { rows: data, total: count ?? 0, q: { ...q, dir } };
}

export type InvoiceListRow = Awaited<ReturnType<typeof invoiceListQuery>>['rows'][number];

/** Full document: header, party, lines with tax snapshots, returned quantities, related documents. */
export async function getInvoice(organizationId: string, id: string) {
  const supabase = await createClient();
  const { data: inv, error } = await supabase
    .from('invoices')
    .select(
      '*, parties(id, name, code, tax_status, ntn, strn, cnic, phone, email, address, credit_limit, payment_terms_days), warehouses(id, code, name)',
    )
    .eq('organization_id', organizationId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!inv) return null;

  const [lines, taxes, related, payments] = await Promise.all([
    supabase
      .from('invoice_lines')
      .select(
        `${INVOICE_LINE_COLUMNS}, products(id, sku, name, sale_rate, purchase_rate, track_inventory, product_units(unit_id, factor, is_base, units(code)))`,
      )
      .eq('invoice_id', id)
      .order('line_no'),
    supabase
      .from('invoice_line_taxes')
      .select(
        'line_id, code, name, kind, treatment, rate, amount_per_unit, base, amount, is_exempt, sort_order',
      )
      .eq('invoice_id', id)
      .order('sort_order'),
    supabase
      .from('invoice_list')
      .select('id, kind, status, number, doc_date, grand_total')
      .eq('organization_id', organizationId)
      .or(
        `original_invoice_id.eq.${id},id.eq.${inv.original_invoice_id ?? id},id.eq.${inv.converted_from_id ?? id}`,
      )
      .neq('id', id)
      .order('created_at'),
    supabase
      .from('payment_allocations')
      .select('id, amount, payments(id, number, payment_date, method, status, direction)')
      .eq('invoice_id', id)
      .order('created_at'),
  ]);
  if (payments.error) throw new Error(payments.error.message);
  if (lines.error) throw new Error(lines.error.message);
  if (taxes.error) throw new Error(taxes.error.message);
  if (related.error) throw new Error(related.error.message);

  // quantities already returned per line (posted credit/debit notes)
  const lineIds = lines.data.map((l) => l.id);
  const returned = new Map<string, number>();
  if (lineIds.length && (inv.kind === 'sale' || inv.kind === 'purchase')) {
    const { data: rl } = await supabase
      .from('invoice_lines')
      .select('original_line_id, qty, unit_factor, invoices!inner(status)')
      .in('original_line_id', lineIds)
      .neq('invoices.status', 'draft');
    for (const r of rl ?? []) {
      const ol = lines.data.find((l) => l.id === r.original_line_id);
      if (!ol || !r.original_line_id) continue;
      returned.set(
        r.original_line_id,
        (returned.get(r.original_line_id) ?? 0) + (r.qty * r.unit_factor) / ol.unit_factor,
      );
    }
  }

  return {
    invoice: inv,
    lines: lines.data.map((l) => ({
      ...l,
      taxes: taxes.data.filter((t) => t.line_id === l.id),
      returned_qty: returned.get(l.id) ?? 0,
    })),
    related: related.data,
    payments: payments.data,
  };
}

export type InvoiceDetail = NonNullable<Awaited<ReturnType<typeof getInvoice>>>;
