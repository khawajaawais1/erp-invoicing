import { IMPORT_MAX_ROWS, TAX_CATEGORIES, type TaxCategory } from './constants';

/**
 * Product import: header normalisation + row validation (pure, unit-tested).
 * The server re-validates in `public.import_products`, which is authoritative.
 */
export const IMPORT_COLUMNS = [
  'sku',
  'name',
  'description',
  'barcode',
  'category',
  'brand',
  'hs_code',
  'base_unit',
  'tax_category',
  'sale_rate',
  'purchase_rate',
  'retail_price',
  'reorder_level',
  'pack_unit',
  'pack_factor',
  'opening_qty',
  'opening_cost',
] as const;
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];
export type ImportRow = Partial<Record<ImportColumn, string>>;

/** Accepted header spellings → canonical column. */
const ALIASES: Record<string, ImportColumn> = {
  sku: 'sku',
  code: 'sku',
  item_code: 'sku',
  product_code: 'sku',
  name: 'name',
  product: 'name',
  product_name: 'name',
  item: 'name',
  item_name: 'name',
  description: 'description',
  details: 'description',
  barcode: 'barcode',
  ean: 'barcode',
  category: 'category',
  group: 'category',
  brand: 'brand',
  make: 'brand',
  hs_code: 'hs_code',
  hs: 'hs_code',
  hscode: 'hs_code',
  pct_code: 'hs_code',
  base_unit: 'base_unit',
  unit: 'base_unit',
  uom: 'base_unit',
  tax_category: 'tax_category',
  tax_type: 'tax_category',
  sale_rate: 'sale_rate',
  sale_price: 'sale_rate',
  selling_price: 'sale_rate',
  rate: 'sale_rate',
  price: 'sale_rate',
  purchase_rate: 'purchase_rate',
  purchase_price: 'purchase_rate',
  cost: 'purchase_rate',
  cost_price: 'purchase_rate',
  buying_price: 'purchase_rate',
  retail_price: 'retail_price',
  mrp: 'retail_price',
  reorder_level: 'reorder_level',
  min_stock: 'reorder_level',
  reorder: 'reorder_level',
  pack_unit: 'pack_unit',
  packaging: 'pack_unit',
  package: 'pack_unit',
  pack_factor: 'pack_factor',
  pack_size: 'pack_factor',
  per_pack: 'pack_factor',
  opening_qty: 'opening_qty',
  opening_stock: 'opening_qty',
  qty: 'opening_qty',
  quantity: 'opening_qty',
  stock: 'opening_qty',
  opening_cost: 'opening_cost',
  unit_cost: 'opening_cost',
};

export function normaliseHeader(h: string): ImportColumn | null {
  const key = h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return ALIASES[key] ?? null;
}

export interface ImportLookups {
  units: ReadonlySet<string>; // lower-cased unit codes
  hsCodes: ReadonlySet<string>;
  existingSkus: ReadonlySet<string>; // lower-cased
}

export interface ValidatedImportRow {
  rowNumber: number; // 1-based data row (excluding header)
  data: ImportRow;
  errors: string[];
  action: 'create' | 'update';
}

export interface ImportPreview {
  rows: ValidatedImportRow[];
  unknownHeaders: string[];
  missingRequired: ImportColumn[];
  validCount: number;
  errorCount: number;
}

const NUM = /^-?\d{1,14}(\.\d{1,6})?$/;
const cleanNumber = (v: string | undefined) =>
  (v ?? '').replace(/[,\s]/g, '').replace(/^Rs\.?/i, '');

/** Map raw records (header → value) into canonical rows and validate each. */
export function buildImportPreview(
  records: readonly Record<string, unknown>[],
  lookups: ImportLookups,
): ImportPreview {
  const headerMap = new Map<string, ImportColumn>();
  const unknownHeaders: string[] = [];
  for (const h of Object.keys(records[0] ?? {})) {
    const col = normaliseHeader(h);
    if (col) headerMap.set(h, col);
    else if (h.trim()) unknownHeaders.push(h);
  }
  const mapped = new Set(headerMap.values());
  const missingRequired = (['sku', 'name', 'base_unit'] as const).filter((c) => !mapped.has(c));

  const seen = new Map<string, number>();
  const rows: ValidatedImportRow[] = records.slice(0, IMPORT_MAX_ROWS + 1).map((rec, i) => {
    const data: ImportRow = {};
    for (const [h, col] of headerMap) {
      const raw = rec[h];
      const s = typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : '';
      if (s !== '') data[col] = s;
    }
    for (const n of [
      'sale_rate',
      'purchase_rate',
      'retail_price',
      'reorder_level',
      'pack_factor',
      'opening_qty',
      'opening_cost',
    ] as const) {
      if (data[n] !== undefined) data[n] = cleanNumber(data[n]);
    }
    if (data.tax_category)
      data.tax_category = data.tax_category.toLowerCase().replace(/[\s-]+/g, '_');

    const errors: string[] = [];
    if (!data.sku) errors.push('SKU is required');
    else if (!/^[A-Za-z0-9.\-_/]{1,40}$/.test(data.sku))
      errors.push('SKU may only contain letters, digits and . - _ /');
    if (!data.name) errors.push('Name is required');
    else if (data.name.length > 200) errors.push('Name is longer than 200 characters');
    if (!data.base_unit) errors.push('Base unit is required');
    else if (!lookups.units.has(data.base_unit.toLowerCase()))
      errors.push(`Unknown unit "${data.base_unit}"`);
    if (data.hs_code && !lookups.hsCodes.has(data.hs_code))
      errors.push(`HS code ${data.hs_code} is not in your HS code list`);
    if (data.tax_category && !(TAX_CATEGORIES as readonly string[]).includes(data.tax_category)) {
      errors.push(`Tax category must be one of: ${TAX_CATEGORIES.join(', ')}`);
    }
    for (const n of [
      'sale_rate',
      'purchase_rate',
      'retail_price',
      'reorder_level',
      'pack_factor',
      'opening_qty',
      'opening_cost',
    ] as const) {
      const v = data[n];
      if (v !== undefined && (!NUM.test(v) || Number(v) < 0))
        errors.push(`${n.replace('_', ' ')} must be a positive number`);
    }
    if (data.pack_unit) {
      if (!lookups.units.has(data.pack_unit.toLowerCase()))
        errors.push(`Unknown packaging unit "${data.pack_unit}"`);
      if (!data.pack_factor || Number(data.pack_factor) <= 0)
        errors.push('Pack factor is required with a packaging unit');
    }
    if (data.sku) {
      const key = data.sku.toLowerCase();
      const prev = seen.get(key);
      if (prev !== undefined) errors.push(`Duplicate SKU (also on row ${String(prev)})`);
      else seen.set(key, i + 1);
    }
    return {
      rowNumber: i + 1,
      data,
      errors,
      action: data.sku && lookups.existingSkus.has(data.sku.toLowerCase()) ? 'update' : 'create',
    };
  });

  if (records.length > IMPORT_MAX_ROWS) {
    const last = rows[rows.length - 1];
    last?.errors.push(`Import at most ${String(IMPORT_MAX_ROWS)} rows at a time`);
  }
  const errorCount = rows.filter((r) => r.errors.length > 0).length;
  return {
    rows,
    unknownHeaders,
    missingRequired,
    validCount: rows.length - errorCount,
    errorCount,
  };
}

/** Header row + two example rows for the downloadable template. */
export const IMPORT_TEMPLATE: {
  headers: readonly ImportColumn[];
  examples: readonly (readonly string[])[];
} = {
  headers: IMPORT_COLUMNS,
  examples: [
    [
      'TOL-001',
      'Toluene',
      '',
      '',
      'Solvents',
      '',
      '2902.3000',
      'L',
      'standard',
      '350',
      '310',
      '',
      '400',
      'drum',
      '200',
      '1000',
      '305',
    ],
    [
      'CSF-001',
      'Caustic soda flakes',
      '',
      '',
      'Alkalis',
      '',
      '',
      'kg',
      'standard',
      '165',
      '140',
      '',
      '50',
      'bag',
      '25',
      '500',
      '140',
    ],
  ],
};

export type { TaxCategory };
