'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  can,
  fromPostgresError,
  productionIdSchema,
  productionOrderSchema,
  recipeActiveSchema,
  recipeSchema,
  reverseProductionSchema,
} from '@erp/shared';
import { ActionError, orgAction } from '@/lib/safe-action';
import { getRecipe, materialStock } from './queries';

function revalidate() {
  for (const s of ['manufacturing', 'products', 'inventory', 'reports'])
    revalidatePath(`/[orgSlug]/${s}`, 'layout');
}

/** RPC messages are written for users; keep them and map the code. */
function rpcError(e: { code?: string; message?: string }): ActionError {
  const mapped = fromPostgresError(e);
  return new ActionError(
    mapped.code === 'INTERNAL' ? mapped : { ...mapped, message: e.message ?? mapped.message },
  );
}

export const saveRecipe = orgAction(
  { name: 'recipes.save', capability: 'production.write' },
  recipeSchema,
  async (d, { supabase }) => {
    const { data, error } = await supabase.rpc('save_recipe', { p: d });
    if (error) throw rpcError(error);
    revalidate();
    return { id: data.id, version: data.version };
  },
);

export const setRecipeActive = orgAction(
  { name: 'recipes.active', capability: 'production.write' },
  recipeActiveSchema,
  async ({ id, active }, { supabase }) => {
    const { error } = await supabase.rpc('set_recipe_active', {
      p_recipe_id: id,
      p_active: active,
    });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);

/** Recipe + stock in the chosen warehouse, for the production editor. */
export const loadRecipeForOrder = orgAction(
  { name: 'production.loadRecipe' },
  z.object({ organizationId: z.uuid(), recipeId: z.uuid(), warehouseId: z.uuid() }),
  async ({ organizationId, recipeId, warehouseId }, { supabase, role }) => {
    const recipe = await getRecipe(organizationId, recipeId, supabase);
    if (!recipe) throw new ActionError({ code: 'NOT_FOUND', message: 'Recipe not found' });
    const stock = await materialStock(
      organizationId,
      warehouseId,
      recipe.lines.map((l) => l.product.id),
      can(role, 'stock.viewCost'),
      supabase,
    );
    return { recipe, stock };
  },
);

/** Stock and cost of extra materials added by hand. */
export const loadMaterialStock = orgAction(
  { name: 'production.stock' },
  z.object({
    organizationId: z.uuid(),
    warehouseId: z.uuid(),
    productIds: z.array(z.uuid()).max(200),
  }),
  async ({ organizationId, warehouseId, productIds }, { supabase, role }) =>
    materialStock(organizationId, warehouseId, productIds, can(role, 'stock.viewCost'), supabase),
);

export const saveProductionOrder = orgAction(
  { name: 'production.save', capability: 'production.write' },
  productionOrderSchema,
  async (d, { supabase }) => {
    const { data, error } = await supabase.rpc('save_production_order', {
      p: { ...d, costs: d.costs.filter((c) => c.description || Number(c.amount) > 0) },
    });
    if (error) throw rpcError(error);
    revalidate();
    return { id: data.id };
  },
);

export const completeProduction = orgAction(
  { name: 'production.complete', capability: 'production.write' },
  productionIdSchema,
  async ({ id }, { supabase }) => {
    const { data, error } = await supabase.rpc('complete_production', { p_order_id: id });
    if (error) throw rpcError(error);
    revalidate();
    return { id: data.id, number: data.number };
  },
);

export const reverseProduction = orgAction(
  { name: 'production.reverse', capability: 'production.write' },
  reverseProductionSchema,
  async ({ id, reason }, { supabase }) => {
    const { error } = await supabase.rpc('reverse_production', {
      p_order_id: id,
      p_reason: reason,
    });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);

export const deleteProductionDraft = orgAction(
  { name: 'production.delete', capability: 'production.write' },
  productionIdSchema,
  async ({ id }, { supabase }) => {
    const { error } = await supabase.rpc('delete_production_draft', { p_order_id: id });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);
