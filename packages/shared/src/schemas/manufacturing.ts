import { z } from 'zod';
import { decimalString, optionalText, uuid } from './common';

const optionalUuid = z
  .union([uuid, z.literal('')])
  .optional()
  .transform((v) => v || undefined);

const uniqueProducts = (lines: readonly { productId: string }[]) =>
  new Set(lines.map((l) => l.productId)).size === lines.length;

export const recipeLineSchema = z.object({
  productId: uuid,
  unitId: uuid,
  qty: decimalString({ min: 0.000001, dp: 6 }),
  wastagePct: z
    .union([decimalString({ min: 0, max: 99.99, dp: 2 }), z.literal('')])
    .optional()
    .transform((v) => v || '0'),
  notes: optionalText(300),
});

/** Payload for public.save_recipe. */
export const recipeSchema = z.object({
  organizationId: uuid,
  id: optionalUuid,
  productId: uuid,
  outputQty: decimalString({ min: 0.000001, dp: 6 }),
  outputUnitId: uuid,
  notes: optionalText(2000),
  lines: z
    .array(recipeLineSchema)
    .min(1, 'Add at least one material')
    .max(200, 'At most 200 materials')
    .refine(uniqueProducts, 'Each material can appear only once; combine the quantities'),
});
export type RecipeInput = z.input<typeof recipeSchema>;

export const recipeActiveSchema = z.object({
  organizationId: uuid,
  id: uuid,
  active: z.boolean(),
});

export const productionLineSchema = z.object({
  productId: uuid,
  unitId: uuid,
  qty: decimalString({ min: 0, dp: 6 }),
});

export const productionCostSchema = z.object({
  description: z.string().trim().max(200),
  amount: z
    .union([decimalString({ min: 0, dp: 2 }), z.literal('')])
    .optional()
    .transform((v) => v || '0'),
});

/** Payload for public.save_production_order (drafts). Empty lines = take them from the recipe. */
export const productionOrderSchema = z
  .object({
    organizationId: uuid,
    id: optionalUuid,
    recipeId: uuid,
    warehouseId: uuid,
    docDate: z.iso.date(),
    outputQty: decimalString({ min: 0.000001, dp: 6 }),
    outputUnitId: uuid,
    notes: optionalText(2000),
    lines: z
      .array(productionLineSchema)
      .max(200, 'At most 200 materials')
      .default([])
      .refine(uniqueProducts, 'Each material can appear only once; combine the quantities'),
    costs: z.array(productionCostSchema).max(50, 'At most 50 extra costs').default([]),
  })
  .superRefine((d, ctx) => {
    d.costs.forEach((c, i) => {
      if (!c.description && Number(c.amount) > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['costs', i, 'description'],
          message: 'Describe the cost',
        });
      }
    });
    if (d.lines.length > 0 && !d.lines.some((l) => Number(l.qty) > 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['lines'],
        message: 'Enter at least one material quantity',
      });
    }
  });
export type ProductionOrderInput = z.input<typeof productionOrderSchema>;

export const productionIdSchema = z.object({ organizationId: uuid, id: uuid });

export const reverseProductionSchema = z.object({
  organizationId: uuid,
  id: uuid,
  reason: z.string().trim().min(3, 'Enter a reason').max(500),
});
