import 'server-only';
import type { ProductionStatus } from '@erp/shared';
import { createClient } from '@/lib/supabase/server';
import { ilikeTerm, param, parseListQuery, rangeOf, type SearchParams } from '@/lib/list';
import {
  PICKER_PRODUCT,
  toPickerProduct,
  type MaterialStock,
  type PickerProductRow,
  type RecipeForOrder,
} from './shape';

type Supabase = Awaited<ReturnType<typeof createClient>>;

export async function recipeList(organizationId: string, sp: SearchParams) {
  const supabase = await createClient();
  const all = param(sp, 'show') === 'all';
  const q = param(sp, 'q')?.trim();
  let query = supabase
    .from('recipe_list')
    .select('*')
    .eq('organization_id', organizationId)
    .order('product_name')
    .order('version', { ascending: false })
    .limit(1000);
  if (!all) query = query.eq('is_active', true);
  if (q) {
    const t = ilikeTerm(q);
    query = query.or(`product_name.ilike.${t},sku.ilike.${t},materials.ilike.${t}`);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return { rows: data, all, q: q ?? '' };
}
export type RecipeRow = Awaited<ReturnType<typeof recipeList>>['rows'][number];

/** Recipe with lines, in picker shape; null when not found. */
export async function getRecipe(
  organizationId: string,
  id: string,
  supabase?: Supabase,
): Promise<
  | (RecipeForOrder & {
      isActive: boolean;
      notes: string | null;
      timesUsed: number;
      lineNotes: (string | null)[];
    })
  | null
> {
  const db = supabase ?? (await createClient());
  const { data, error } = await db
    .from('recipes')
    .select(
      `id, version, output_qty, output_unit_id, output_qty_base, is_active, notes,
       product:products(${PICKER_PRODUCT}),
       recipe_lines(line_no, unit_id, qty, unit_factor, wastage_pct, notes, product:products(${PICKER_PRODUCT}))`,
    )
    .eq('organization_id', organizationId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const { count } = await db
    .from('production_orders')
    .select('id', { count: 'exact', head: true })
    .eq('recipe_id', id)
    .neq('status', 'draft');
  const lines = [...data.recipe_lines].sort((a, b) => a.line_no - b.line_no);
  return {
    id: data.id,
    version: data.version,
    outputQty: data.output_qty,
    outputUnitId: data.output_unit_id,
    outputQtyBase: data.output_qty_base,
    isActive: data.is_active,
    notes: data.notes,
    timesUsed: count ?? 0,
    product: toPickerProduct(data.product),
    lines: lines.map((l) => ({
      product: toPickerProduct(l.product as PickerProductRow),
      unitId: l.unit_id,
      qty: l.qty,
      unitFactor: l.unit_factor,
      wastagePct: l.wastage_pct,
    })),
    lineNotes: lines.map((l) => l.notes),
  };
}

export async function activeRecipes(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('recipe_list')
    .select('id, product_id, product_name, sku, version, output_qty, unit_code')
    .eq('organization_id', organizationId)
    .eq('is_active', true)
    .order('product_name');
  if (error) throw new Error(error.message);
  return data;
}
export type RecipeOption = Awaited<ReturnType<typeof activeRecipes>>[number];

/** Base-unit stock in a warehouse and average costs for some products. */
export async function materialStock(
  organizationId: string,
  warehouseId: string,
  productIds: string[],
  showCost: boolean,
  supabase?: Supabase,
): Promise<MaterialStock> {
  const db = supabase ?? (await createClient());
  if (productIds.length === 0) return { available: {}, avgCost: {} };
  const [levels, costs] = await Promise.all([
    db
      .from('stock_levels')
      .select('product_id, qty')
      .eq('organization_id', organizationId)
      .eq('warehouse_id', warehouseId)
      .in('product_id', productIds),
    db
      .from('product_costs')
      .select('product_id, avg_cost')
      .eq('organization_id', organizationId)
      .in('product_id', productIds),
  ]);
  if (levels.error) throw new Error(levels.error.message);
  if (costs.error) throw new Error(costs.error.message);
  const available: Record<string, number> = {};
  const avgCost: Record<string, number | null> = {};
  for (const id of productIds) {
    available[id] = 0;
    avgCost[id] = showCost ? 0 : null;
  }
  for (const l of levels.data) available[l.product_id] = l.qty;
  if (showCost) for (const c of costs.data) avgCost[c.product_id] = c.avg_cost;
  return { available, avgCost };
}

export const PRODUCTION_SORTS = ['doc_date', 'number', 'product_name', 'total_cost'] as const;

export async function productionList(
  organizationId: string,
  sp: SearchParams,
  opts: { paged: boolean; limit?: number } = { paged: true },
) {
  const supabase = await createClient();
  const q = parseListQuery(sp, PRODUCTION_SORTS, 'doc_date');
  const dir = param(sp, 'dir') ? q.dir : 'desc';
  const status = param(sp, 'status');
  let query = supabase
    .from('production_order_list')
    .select('*', { count: 'exact' })
    .eq('organization_id', organizationId);
  if (status === 'draft' || status === 'completed' || status === 'reversed')
    query = query.eq('status', status satisfies ProductionStatus);
  if (q.q) {
    const t = ilikeTerm(q.q);
    query = query.or(
      `number.ilike.${t},product_name.ilike.${t},sku.ilike.${t},materials.ilike.${t}`,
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
  return { rows: data, total: count ?? 0, q: { ...q, dir }, status: status ?? '' };
}
export type ProductionRow = Awaited<ReturnType<typeof productionList>>['rows'][number];

export async function getProductionOrder(organizationId: string, id: string) {
  const supabase = await createClient();
  const [order, lines, costs] = await Promise.all([
    supabase
      .from('production_order_list')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('production_order_lines')
      .select(
        `id, line_no, product_id, unit_id, unit_factor, planned_qty, qty, qty_base,
         units(code), product:products(${PICKER_PRODUCT})`,
      )
      .eq('organization_id', organizationId)
      .eq('order_id', id)
      .order('line_no'),
    supabase
      .from('production_order_costs')
      .select('id, line_no, description, amount')
      .eq('organization_id', organizationId)
      .eq('order_id', id)
      .order('line_no'),
  ]);
  if (order.error) throw new Error(order.error.message);
  if (lines.error) throw new Error(lines.error.message);
  // Line costs: only returned to roles that may see cost (empty otherwise).
  const lineCosts = await supabase.rpc('production_line_costs_visible', { p_order_id: id });
  if (lineCosts.error) throw new Error(lineCosts.error.message);
  const costOf = new Map(lineCosts.data.map((c) => [c.line_id, c]));
  if (costs.error) throw new Error(costs.error.message);
  if (!order.data) return null;
  const { data: extra } = await supabase
    .from('production_orders')
    .select(
      'output_unit_id, completed_by, reversed_by, reverse_date, reverse_reason, created_by, unit_factor',
    )
    .eq('id', id)
    .single();
  return {
    order: { ...order.data, ...extra },
    lines: lines.data.map((l) => ({
      ...l,
      unit_cost: costOf.get(l.id)?.unit_cost ?? null,
      cost: costOf.get(l.id)?.cost ?? null,
      product: toPickerProduct(l.product as PickerProductRow),
    })),
    costs: costs.data,
  };
}
export type ProductionDetail = NonNullable<Awaited<ReturnType<typeof getProductionOrder>>>;

/** Recipes that use a product as a material, with what production has consumed. */
export async function whereUsed(productId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('product_where_used', { p_product_id: productId });
  if (error) throw new Error(error.message);
  return data;
}

export async function activeRecipeFor(organizationId: string, productId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('recipe_list')
    .select('id, version, output_qty, unit_code, materials, material_count, times_used')
    .eq('organization_id', organizationId)
    .eq('product_id', productId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
