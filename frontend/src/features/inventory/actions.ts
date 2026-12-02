'use server';
import { revalidatePath } from 'next/cache';
import { adjustStockSchema, openingStockSchema, transferStockSchema } from '@erp/shared';
import { orgAction, unwrap } from '@/lib/safe-action';

function revalidate() {
  revalidatePath('/[orgSlug]/inventory', 'layout');
  revalidatePath('/[orgSlug]/products', 'layout');
}

// Quantities / costs go to Postgres as exact decimal strings (never floats).
const num = (v: string) => v as unknown as number;

export const recordOpeningStock = orgAction(
  { name: 'stock.opening', capability: 'stock.adjust' },
  openingStockSchema,
  async (d, { supabase }) => {
    unwrap(
      await supabase.rpc('record_opening_stock', {
        p_org_id: d.organizationId,
        p_product_id: d.productId,
        p_warehouse_id: d.warehouseId,
        p_qty: num(d.qty),
        p_unit_id: d.unitId,
        p_unit_cost: num(d.unitCost),
        ...(d.date && { p_date: d.date }),
      }),
    );
    revalidate();
    return { ok: true as const };
  },
);

export const adjustStock = orgAction(
  { name: 'stock.adjust', capability: 'stock.adjust' },
  adjustStockSchema,
  async (d, { supabase }) => {
    unwrap(
      await supabase.rpc('adjust_stock', {
        p_org_id: d.organizationId,
        p_product_id: d.productId,
        p_warehouse_id: d.warehouseId,
        p_qty: num(d.qty),
        p_unit_id: d.unitId,
        p_reason: d.reason,
        ...(d.unitCost && { p_unit_cost: num(d.unitCost) }),
        ...(d.date && { p_date: d.date }),
      }),
    );
    revalidate();
    return { ok: true as const };
  },
);

export const transferStock = orgAction(
  { name: 'stock.transfer', capability: 'stock.adjust' },
  transferStockSchema,
  async (d, { supabase }) => {
    unwrap(
      await supabase.rpc('transfer_stock', {
        p_org_id: d.organizationId,
        p_product_id: d.productId,
        p_from_warehouse_id: d.fromWarehouseId,
        p_to_warehouse_id: d.toWarehouseId,
        p_qty: num(d.qty),
        p_unit_id: d.unitId,
        ...(d.reason && { p_reason: d.reason }),
        ...(d.date && { p_date: d.date }),
      }),
    );
    revalidate();
    return { ok: true as const };
  },
);
