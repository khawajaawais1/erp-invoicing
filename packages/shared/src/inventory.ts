import { dec, type DecimalInput, type DecimalValue } from './money';

/** Decimals kept for quantities and per-unit costs (numeric(18,6) in the DB). */
export const QTY_DP = 6;

/**
 * Weighted-average cost after an inflow. Mirrors `public.weighted_average_cost()`
 * (pgTAP tests the same cases). When nothing is on hand the inflow cost wins.
 */
export function weightedAverageCost(
  oldQty: DecimalInput,
  oldAvg: DecimalInput,
  inQty: DecimalInput,
  inCost: DecimalInput,
): DecimalValue {
  const q0 = dec(oldQty);
  if (q0.lte(0)) return dec(inCost).toDecimalPlaces(QTY_DP);
  const q1 = dec(inQty);
  return q0.times(oldAvg).plus(q1.times(inCost)).div(q0.plus(q1)).toDecimalPlaces(QTY_DP);
}

/** Quantity in a packaging unit → base units (e.g. 3 drums × 200 = 600 L). */
export function toBaseQty(qty: DecimalInput, factor: DecimalInput): DecimalValue {
  return dec(qty).times(factor).toDecimalPlaces(QTY_DP);
}

/** Base units → packaging units (e.g. 600 L ÷ 200 = 3 drums). */
export function fromBaseQty(baseQty: DecimalInput, factor: DecimalInput): DecimalValue {
  return dec(baseQty).div(factor).toDecimalPlaces(QTY_DP);
}

/** Price of a packaging unit derived from the base price (unless overridden). */
export function packPrice(
  basePrice: DecimalInput,
  factor: DecimalInput,
  override?: DecimalInput | null,
): DecimalValue {
  return override !== undefined && override !== null
    ? dec(override)
    : dec(basePrice).times(factor).toDecimalPlaces(4);
}

/** Format a quantity: up to 3 decimals, no trailing zeros, grouped by locale. */
export function formatQty(value: DecimalInput, locale = 'en-PK', unit?: string): string {
  const n = dec(value).toDecimalPlaces(3);
  const text = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(
    n.toFixed(3) as `${number}`,
  );
  return unit ? `${text} ${unit}` : text;
}

/**
 * Cost to suggest for opening stock: the product's purchase rate (per base unit) times
 * the chosen unit's size, e.g. 300 per L → 60,000 per 200 L drum. Empty when no rate is set.
 */
export function suggestedUnitCost(
  purchaseRatePerBase: DecimalInput | null | undefined,
  unitFactor: DecimalInput,
): string {
  if (purchaseRatePerBase === null || purchaseRatePerBase === undefined) return '';
  const rate = dec(purchaseRatePerBase);
  if (rate.lte(0)) return '';
  return rate.times(dec(unitFactor)).toDecimalPlaces(4).toString();
}
