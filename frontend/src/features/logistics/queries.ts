import 'server-only';
import type { TripStatus } from '@erp/shared';
import { createClient } from '@/lib/supabase/server';
import { ilikeTerm, param, parseListQuery, rangeOf, type SearchParams } from '@/lib/list';

export async function vehicleList(organizationId: string, opts: { archived?: boolean } = {}) {
  const supabase = await createClient();
  let q = supabase
    .from('vehicle_list')
    .select('*')
    .eq('organization_id', organizationId)
    .order('registration_no');
  q = opts.archived ? q.not('archived_at', 'is', null) : q.is('archived_at', null);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}
export type VehicleRow = Awaited<ReturnType<typeof vehicleList>>[number];

export const TRIP_SORTS = ['trip_date', 'number', 'registration_no', 'liters'] as const;

export async function tripList(
  organizationId: string,
  sp: SearchParams,
  opts: { paged: boolean; limit?: number } = { paged: true },
) {
  const supabase = await createClient();
  const q = parseListQuery(sp, TRIP_SORTS, 'trip_date');
  const dir = param(sp, 'dir') ? q.dir : 'desc';
  const status = param(sp, 'status');
  const vehicle = param(sp, 'vehicle');
  let query = supabase
    .from('trip_list')
    .select('*', { count: 'exact' })
    .eq('organization_id', organizationId);
  if (
    status === 'planned' ||
    status === 'dispatched' ||
    status === 'completed' ||
    status === 'cancelled'
  )
    query = query.eq('status', status satisfies TripStatus);
  if (vehicle && /^[0-9a-f-]{36}$/i.test(vehicle)) query = query.eq('vehicle_id', vehicle);
  if (q.q) {
    const t = ilikeTerm(q.q);
    query = query.or(
      `number.ilike.${t},registration_no.ilike.${t},driver_name.ilike.${t},customers.ilike.${t},route.ilike.${t}`,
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
export type TripRow = Awaited<ReturnType<typeof tripList>>['rows'][number];

export async function getTrip(organizationId: string, id: string) {
  const supabase = await createClient();
  const [trip, stops, expenses] = await Promise.all([
    supabase
      .from('trip_list')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('trip_stop_list')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('trip_id', id)
      .order('stop_no'),
    supabase
      .from('trip_expenses')
      .select('id, line_no, category, description, liters, amount')
      .eq('organization_id', organizationId)
      .eq('trip_id', id)
      .order('line_no'),
  ]);
  if (trip.error) throw new Error(trip.error.message);
  if (stops.error) throw new Error(stops.error.message);
  if (expenses.error) throw new Error(expenses.error.message);
  if (!trip.data) return null;
  return { trip: trip.data, stops: stops.data, expenses: expenses.data };
}
export type TripDetail = NonNullable<Awaited<ReturnType<typeof getTrip>>>;
export type TripStopRow = TripDetail['stops'][number];

/** Posted sales invoices that can still be loaded. */
export async function deliverableInvoices(organizationId: string, search?: string, limit = 50) {
  const supabase = await createClient();
  let q = supabase
    .from('deliverable_invoice_list')
    .select('id, number, doc_date, party_name, city, grand_total, liters, kg, warehouse_id')
    .eq('organization_id', organizationId)
    .order('doc_date', { ascending: false })
    .order('number', { ascending: false })
    .limit(limit);
  if (search?.trim()) {
    const t = ilikeTerm(search.trim());
    q = q.or(`number.ilike.${t},party_name.ilike.${t},city.ilike.${t}`);
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}
export type DeliverableInvoice = Awaited<ReturnType<typeof deliverableInvoices>>[number];

/** The trips an invoice has been on (latest first). */
export async function tripsForInvoice(invoiceId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('trip_stops')
    .select(
      'delivery_status, delivered_at, received_by, note, is_active, trips(id, number, status, trip_date)',
    )
    .eq('invoice_id', invoiceId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}
