import type { ProductSearchResult } from '@/features/products/actions';

/** Columns to embed a product in the shape the product picker uses. */
export const PICKER_PRODUCT =
  'id, sku, name, sale_rate, purchase_rate, product_units(unit_id, factor, is_base, units(code))';

export interface PickerProductRow {
  id: string;
  sku: string | null;
  name: string;
  sale_rate: number;
  purchase_rate: number;
  product_units: { unit_id: string; factor: number; is_base: boolean; units: { code: string } }[];
}

export function toPickerProduct(p: PickerProductRow): ProductSearchResult {
  return {
    id: p.id,
    sku: p.sku ?? '',
    name: p.name,
    saleRate: p.sale_rate,
    purchaseRate: p.purchase_rate,
    units: p.product_units
      .map((u) => ({ unitId: u.unit_id, code: u.units.code, factor: u.factor, isBase: u.is_base }))
      .sort((a, b) => a.factor - b.factor),
  };
}

/** A recipe as the production editor needs it. */
export interface RecipeForOrder {
  id: string;
  version: number;
  outputQty: number;
  outputUnitId: string;
  outputQtyBase: number;
  product: ProductSearchResult;
  lines: {
    product: ProductSearchResult;
    unitId: string;
    qty: number;
    unitFactor: number;
    wastagePct: number;
  }[];
}

/** Stock on hand (base units) per product in one warehouse, and average cost (null when hidden). */
export interface MaterialStock {
  available: Record<string, number>;
  avgCost: Record<string, number | null>;
}
