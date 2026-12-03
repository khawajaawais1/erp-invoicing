import { dec, sum, type DecimalInput, type DecimalValue } from './money';
import { QTY_DP } from './inventory';

/**
 * Material needed for a production order, in the recipe line's unit.
 * recipe qty × (order output ÷ recipe output) × (1 + wastage%), rounded to 6 decimals.
 * Mirrors `public.recipe_scaled_qty()` (pgTAP tests the same cases).
 * Outputs are compared in base units so a recipe for 1 carton can make 30 pieces.
 */
export function scaleRecipeQty(
  lineQty: DecimalInput,
  recipeOutputBase: DecimalInput,
  orderOutputBase: DecimalInput,
  wastagePct: DecimalInput = 0,
): DecimalValue {
  const out = dec(recipeOutputBase);
  if (out.lte(0)) throw new RangeError('Recipe output must be positive');
  return dec(lineQty)
    .times(orderOutputBase)
    .div(out)
    .times(dec(1).plus(dec(wastagePct).div(100)))
    .toDecimalPlaces(QTY_DP);
}

export interface ProductionCostLine {
  /** Quantity used, in base units. */
  qtyBase: DecimalInput;
  /** Cost per base unit (the weighted average at the time). */
  unitCost: DecimalInput;
}

export interface ProductionCost {
  materialCost: DecimalValue;
  extraCost: DecimalValue;
  totalCost: DecimalValue;
  /** Per base unit of the finished product; null when nothing is produced. */
  unitCost: DecimalValue | null;
}

/**
 * Cost of a production order, as `public.complete_production` computes it: each material
 * line rounded to 4 decimals, plus extra costs; unit cost to 6 decimals.
 */
export function productionCost(
  lines: readonly ProductionCostLine[],
  extras: readonly DecimalInput[],
  outputQtyBase: DecimalInput,
): ProductionCost {
  const materialCost = sum(lines.map((l) => dec(l.qtyBase).times(l.unitCost).toDecimalPlaces(4)));
  const extraCost = sum(extras.map((e) => dec(e).toDecimalPlaces(4)));
  const totalCost = materialCost.plus(extraCost);
  const out = dec(outputQtyBase);
  return {
    materialCost,
    extraCost,
    totalCost,
    unitCost: out.gt(0) ? totalCost.div(out).toDecimalPlaces(QTY_DP) : null,
  };
}
