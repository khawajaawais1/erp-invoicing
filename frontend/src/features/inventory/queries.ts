import 'server-only';
import { MOVEMENT_TYPES, sum } from '@erp/shared';
import { createClient } from '@/lib/supabase/server';
import {
  ilikeTerm,
  param,
  parseListQuery,
  rangeOf,
  uuidParam,
  type SearchParams,
} from '@/lib/list';

export const STOCK_SORTS = ['product_name', 'sku', 'warehouse_name', 'qty', 'value'] as const;
export const MOVEMENT_SORTS = ['movement_date', 'product_name', 'qty', 'value'] as const;

/** Stock levels per product × warehouse (shared by page + export). */
export async function stockListQuery(
  organizationId: string,
  sp: SearchParams,
  opts: { paged: boolean; limit?: number },
) {
  const supabase = await createClient();
  const q = parseListQuery(sp, STOCK_SORTS, 'product_name');
  const warehouseId = uuidParam(sp, 'warehouse');
  const categoryId = uuidParam(sp, 'category');
  let query = supabase
    .from('stock_overview')
    .select('*', { count: 'exact' })
    .eq('organization_id', organizationId)
    .is('product_archived_at', null);
  if (warehouseId) query = query.eq('warehouse_id', warehouseId);
  if (categoryId) query = query.eq('category_id', categoryId);
  if (param(sp, 'nonzero') !== '0') query = query.neq('qty', 0);
  if (q.q) {
    const t = ilikeTerm(q.q);
    query = query.or(`product_name.ilike.${t},sku.ilike.${t}`);
  }
  query = query.order(q.sort, { ascending: q.dir === 'asc' }).order('product_id');
  if (opts.paged) {
    const [from, to] = rangeOf(q);
    query = query.range(from, to);
  } else {
    query = query.limit(opts.limit ?? 10_000);
  }
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { rows: data, total: count ?? 0, q };
}

/** Totals for the stock page header (valuation and low-stock count over all products). */
export async function stockSummary(organizationId: string) {
  const supabase = await createClient();
  const [value, low, tracked] = await Promise.all([
    supabase
      .from('product_list')
      .select('stock_value')
      .eq('organization_id', organizationId)
      .is('archived_at', null)
      .neq('qty_on_hand', 0)
      .limit(100_000),
    supabase
      .from('product_list')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .is('archived_at', null)
      .eq('is_low_stock', true),
    supabase
      .from('product_list')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .is('archived_at', null)
      .eq('track_inventory', true),
  ]);
  if (value.error) throw new Error(value.error.message);
  return {
    totalValue: sum(value.data.map((r) => String(r.stock_value ?? 0))).toFixed(2),
    lowStock: low.count ?? 0,
    tracked: tracked.count ?? 0,
  };
}

/** Stock ledger with filters (type, warehouse, product, date range). */
export async function movementListQuery(
  organizationId: string,
  sp: SearchParams,
  opts: { paged: boolean; limit?: number },
) {
  const supabase = await createClient();
  const q = parseListQuery(sp, MOVEMENT_SORTS, 'movement_date');
  const dir = param(sp, 'dir') ? q.dir : 'desc';
  const type = param(sp, 'type');
  const from = param(sp, 'from');
  const to = param(sp, 'to');
  let query = supabase
    .from('stock_movement_list')
    .select('*', { count: 'exact' })
    .eq('organization_id', organizationId);
  const wh = uuidParam(sp, 'warehouse');
  const product = uuidParam(sp, 'product');
  if (wh) query = query.eq('warehouse_id', wh);
  if (product) query = query.eq('product_id', product);
  if (type && (MOVEMENT_TYPES as readonly string[]).includes(type))
    query = query.eq('movement_type', type as (typeof MOVEMENT_TYPES)[number]);
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) query = query.gte('movement_date', from);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) query = query.lte('movement_date', to);
  if (q.q) {
    const t = ilikeTerm(q.q);
    query = query.or(`product_name.ilike.${t},sku.ilike.${t},reason.ilike.${t}`);
  }
  query = query
    .order(q.sort, { ascending: dir === 'asc' })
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
