import 'server-only';
import type { PaymentDirection } from '@erp/shared';
import { createClient } from '@/lib/supabase/server';
import {
  ilikeTerm,
  param,
  parseListQuery,
  rangeOf,
  uuidParam,
  type SearchParams,
} from '@/lib/list';

export const PAYMENT_SORTS = [
  'payment_date',
  'number',
  'party_name',
  'amount',
  'unallocated',
] as const;

export async function paymentListQuery(
  organizationId: string,
  direction: PaymentDirection,
  sp: SearchParams,
  opts: { paged: boolean; limit?: number },
) {
  const supabase = await createClient();
  const q = parseListQuery(sp, PAYMENT_SORTS, 'payment_date');
  const dir = param(sp, 'dir') ? q.dir : 'desc';
  const state = param(sp, 'state');
  const method = param(sp, 'method');
  const party = uuidParam(sp, 'party');
  const from = param(sp, 'from');
  const to = param(sp, 'to');
  let query = supabase
    .from('payment_list')
    .select('*', { count: 'exact' })
    .eq('organization_id', organizationId)
    .eq('direction', direction);
  if (state === 'void') query = query.eq('status', 'void');
  else if (state === 'on_account') query = query.eq('status', 'posted').gt('unallocated', 0);
  else if (state === 'posted') query = query.eq('status', 'posted');
  if (method) query = query.eq('method', method as 'cash');
  if (party) query = query.eq('party_id', party);
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) query = query.gte('payment_date', from);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) query = query.lte('payment_date', to);
  if (q.q) {
    const t = ilikeTerm(q.q);
    query = query.or(
      `number.ilike.${t},party_name.ilike.${t},reference.ilike.${t},invoice_numbers.ilike.${t}`,
    );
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

export async function getPayment(organizationId: string, id: string) {
  const supabase = await createClient();
  const { data: pay, error } = await supabase
    .from('payments')
    .select('*, parties(id, name, code, ntn, cnic, tax_status)')
    .eq('organization_id', organizationId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!pay) return null;
  const { data: allocs, error: e2 } = await supabase
    .from('payment_allocations')
    .select(
      'id, amount, created_at, invoices(id, kind, number, doc_date, due_date, grand_total, balance, status)',
    )
    .eq('payment_id', id)
    .order('created_at');
  if (e2) throw new Error(e2.message);
  return { payment: pay, allocations: allocs };
}
export type PaymentDetail = NonNullable<Awaited<ReturnType<typeof getPayment>>>;

/** Open invoices of a party that a receipt/payment can settle, oldest due first. */
export async function openInvoices(
  organizationId: string,
  partyId: string,
  direction: PaymentDirection,
) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('invoice_list')
    .select('id, number, doc_date, due_date, grand_total, balance, is_overdue')
    .eq('organization_id', organizationId)
    .eq('party_id', partyId)
    .eq('kind', direction === 'receipt' ? 'sale' : 'purchase')
    .in('status', ['posted', 'partially_paid'])
    .gt('balance', 0)
    .order('due_date', { ascending: true, nullsFirst: true })
    .order('doc_date')
    .limit(500);
  if (error) throw new Error(error.message);
  return data;
}
export type OpenInvoice = Awaited<ReturnType<typeof openInvoices>>[number];

export async function partyStatement(partyId: string, from?: string, to?: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('party_statement', {
    p_party_id: partyId,
    ...(from && { p_from: from }),
    ...(to && { p_to: to }),
  });
  if (error) throw new Error(error.message);
  return data;
}
export type StatementRow = Awaited<ReturnType<typeof partyStatement>>[number];

export async function partyAging(
  organizationId: string,
  direction: PaymentDirection,
  asOf?: string,
) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('party_aging', {
    p_org_id: organizationId,
    p_direction: direction,
    ...(asOf && { p_as_of: asOf }),
  });
  if (error) throw new Error(error.message);
  return data;
}
export type AgingRow = Awaited<ReturnType<typeof partyAging>>[number];
