import 'server-only';
import { createClient } from '@/lib/supabase/server';
import {
  ilikeTerm,
  rangeOf,
  type SearchParams,
  parseListQuery,
  uuidParam,
  param,
} from '@/lib/list';

export const PRODUCT_SORTS = [
  'name',
  'sku',
  'sale_rate',
  'purchase_rate',
  'qty_on_hand',
  'stock_value',
  'updated_at',
] as const;

export interface ProductFilters {
  categoryId?: string;
  brandId?: string;
  hsCodeId?: string;
  lowStock: boolean;
}

export function parseProductQuery(sp: SearchParams) {
  const q = parseListQuery(sp, PRODUCT_SORTS, 'name');
  const filters: ProductFilters = {
    categoryId: uuidParam(sp, 'category'),
    brandId: uuidParam(sp, 'brand'),
    hsCodeId: uuidParam(sp, 'hs'),
    lowStock: param(sp, 'low') === '1',
  };
  return { q, filters };
}

/** Builds the filtered product_list query (shared by the table page and exports). */
export async function productListQuery(
  organizationId: string,
  sp: SearchParams,
  opts: { paged: boolean; limit?: number },
) {
  const supabase = await createClient();
  const { q, filters } = parseProductQuery(sp);
  let query = supabase
    .from('product_list')
    .select('*', { count: 'exact' })
    .eq('organization_id', organizationId);
  if (q.status === 'active') query = query.is('archived_at', null);
  else if (q.status === 'archived') query = query.not('archived_at', 'is', null);
  if (q.q) {
    const t = ilikeTerm(q.q);
    query = query.or(`name.ilike.${t},sku.ilike.${t},barcode.ilike.${t},hs_code.ilike.${t}`);
  }
  if (filters.categoryId) query = query.eq('category_id', filters.categoryId);
  if (filters.brandId) query = query.eq('brand_id', filters.brandId);
  if (filters.hsCodeId) query = query.eq('hs_code_id', filters.hsCodeId);
  if (filters.lowStock) query = query.eq('is_low_stock', true);
  query = query.order(q.sort, { ascending: q.dir === 'asc' }).order('id');
  if (opts.paged) {
    const [from, to] = rangeOf(q);
    query = query.range(from, to);
  } else {
    query = query.limit(opts.limit ?? 10_000);
  }
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { rows: data, total: count ?? 0, q, filters };
}

export type ProductListRow = Awaited<ReturnType<typeof productListQuery>>['rows'][number];

/** One product with packaging units and per-warehouse stock. */
export async function getProduct(organizationId: string, id: string) {
  const supabase = await createClient();
  const [product, units, levels] = await Promise.all([
    supabase
      .from('product_list')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('product_units')
      .select(
        'id, unit_id, factor, is_base, is_default_sale, is_default_purchase, barcode, weight_kg, volume_l, sale_rate, purchase_rate, units(code, name)',
      )
      .eq('organization_id', organizationId)
      .eq('product_id', id)
      .order('is_base', { ascending: false })
      .order('factor'),
    supabase
      .from('stock_overview')
      .select('warehouse_id, warehouse_code, warehouse_name, qty, value')
      .eq('organization_id', organizationId)
      .eq('product_id', id)
      .order('warehouse_name'),
  ]);
  if (product.error) throw new Error(product.error.message);
  if (units.error) throw new Error(units.error.message);
  if (levels.error) throw new Error(levels.error.message);
  return product.data ? { product: product.data, units: units.data, levels: levels.data } : null;
}

export type ProductDetail = NonNullable<Awaited<ReturnType<typeof getProduct>>>;

/** Recent ledger rows for one product. */
export async function getProductMovements(organizationId: string, productId: string, limit = 20) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('stock_movement_list')
    .select(
      'id, movement_type, qty, unit_cost, value, movement_date, reason, warehouse_code, created_by_name, created_at',
    )
    .eq('organization_id', organizationId)
    .eq('product_id', productId)
    .order('movement_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data;
}

/** Change history from the audit log (RLS: owners/admins only — others get []). */
export async function getProductHistory(organizationId: string, productId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('audit_logs')
    .select('id, action, changed_columns, before, after, at, actor_id')
    .eq('organization_id', organizationId)
    .in('table_name', ['products', 'product_units'])
    .or(
      `row_id.eq.${productId},after->>product_id.eq.${productId},before->>product_id.eq.${productId}`,
    )
    .order('at', { ascending: false })
    .limit(50);
  return data ?? [];
}
