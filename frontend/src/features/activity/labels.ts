/** Friendly names for audited tables (activity log). Unknown tables fall back to their name. */
export const ENTITY_LABELS: Record<string, string> = {
  invoices: 'Document',
  invoice_lines: 'Document line',
  payments: 'Payment',
  payment_allocations: 'Payment allocation',
  products: 'Product',
  product_units: 'Product unit',
  parties: 'Customer / supplier',
  categories: 'Category',
  brands: 'Brand',
  hs_codes: 'HS code',
  units: 'Unit',
  warehouses: 'Warehouse',
  stock_movements: 'Stock movement',
  tax_types: 'Tax type',
  tax_rules: 'Tax rule',
  organizations: 'Organization settings',
  organization_members: 'Member',
  invitations: 'Invitation',
  accounting_periods: 'Month',
  einvoice_settings: 'FBR settings',
  recipes: 'Recipe',
  production_orders: 'Production order',
};

/** Tables offered in the filter, most useful first. */
export const ENTITY_FILTER = [
  'invoices',
  'payments',
  'production_orders',
  'recipes',
  'products',
  'parties',
  'stock_movements',
  'tax_rules',
  'accounting_periods',
  'organization_members',
  'invitations',
  'organizations',
  'warehouses',
  'categories',
  'hs_codes',
  'units',
] as const;

/** Where a row can be opened, if anywhere. */
export function entityHref(
  slug: string,
  table: string,
  rowId: string | null,
  after: Record<string, unknown> | null,
  before: Record<string, unknown> | null,
) {
  if (!rowId) return null;
  const row = after ?? before ?? {};
  switch (table) {
    case 'invoices': {
      const kind = typeof row.kind === 'string' ? row.kind : '';
      const section =
        kind === 'purchase' || kind === 'debit_note'
          ? 'purchases'
          : kind === 'quotation'
            ? 'quotations'
            : 'sales';
      return `/${slug}/${section}/${rowId}`;
    }
    case 'payments':
      return `/${slug}/payments/${rowId}`;
    case 'products':
      return `/${slug}/products/${rowId}`;
    case 'parties':
      return `/${slug}/${row.is_customer ? 'customers' : 'suppliers'}/${rowId}`;
    default:
      return null;
  }
}

const HIDDEN = new Set([
  'id',
  'organization_id',
  'created_at',
  'created_by',
  'updated_at',
  'updated_by',
  'search_vector',
]);

/** Field-level differences for display. Inserts/deletes list the non-empty fields. */
const ISO_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function diffRows(
  action: string,
  changed: readonly string[] | null,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  opts: { people?: ReadonlyMap<string, string>; formatTime?: (iso: string) => string } = {},
) {
  const keys =
    action === 'update'
      ? (changed ?? []).filter((k) => !HIDDEN.has(k))
      : Object.keys(after ?? before ?? {}).filter(
          (k) => !HIDDEN.has(k) && (after ?? before ?? {})[k] !== null,
        );
  const show = (v: unknown): string => {
    if (v === null || v === undefined) return '—';
    if (typeof v === 'string') {
      if (UUID.test(v) && opts.people?.has(v)) return opts.people.get(v) ?? v;
      if (ISO_TS.test(v) && opts.formatTime) return opts.formatTime(v);
      return v;
    }
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return JSON.stringify(v);
  };
  return keys.slice(0, 40).map((k) => ({
    field: k.replace(/_/g, ' '),
    before: show(before?.[k]),
    after: show(after?.[k]),
  }));
}
