/** ISO-4217 currencies offered in onboarding. Extend freely. */
export const CURRENCIES = ['PKR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'INR', 'BDT', 'UAH'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const DEFAULT_CURRENCY: CurrencyCode = 'PKR';
export const DEFAULT_LOCALE = 'en-PK';
export const DEFAULT_TIMEZONE = 'Asia/Karachi';
/** Pakistan's fiscal year starts in July. */
export const DEFAULT_FISCAL_YEAR_START_MONTH = 7;

/** Upload constraints, enforced in Server Actions *and* Storage bucket config. */
export const UPLOAD_LIMITS = {
  logo: {
    maxBytes: 1024 * 1024,
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp'] as const,
  },
} as const;

export const ORG_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
export const INVOICE_PREFIX_PATTERN = /^[A-Z0-9-]{1,10}$/;

/** Cookie that remembers the last active organization slug. */
export const ACTIVE_ORG_COOKIE = 'erp_active_org';

/** Slugs that collide with top-level routes. Mirrored by a CHECK on organizations.slug. */
export const RESERVED_SLUGS = [
  'admin',
  'api',
  'app',
  'auth',
  'login',
  'logout',
  'signup',
  'onboarding',
  'settings',
  'accept-invite',
  'verify',
  'magic-link',
  'forgot-password',
  'reset-password',
  'suspended',
  'static',
  'public',
  'www',
  'help',
  'support',
  'billing',
] as const;

/** MUST match the `public.tax_category` enum. */
export const TAX_CATEGORIES = [
  'standard',
  'reduced',
  'exempt',
  'zero_rated',
  'fixed_per_unit',
] as const;
export type TaxCategory = (typeof TAX_CATEGORIES)[number];
export const TAX_CATEGORY_LABELS: Readonly<Record<TaxCategory, string>> = {
  standard: 'Standard rate',
  reduced: 'Reduced rate',
  exempt: 'Exempt',
  zero_rated: 'Zero-rated',
  fixed_per_unit: 'Fixed per unit (e.g. per liter)',
};

/** MUST match the `public.unit_dimension` enum. */
export const UNIT_DIMENSIONS = ['count', 'mass', 'volume', 'length', 'area'] as const;
export type UnitDimension = (typeof UNIT_DIMENSIONS)[number];
export const UNIT_DIMENSION_LABELS: Readonly<Record<UnitDimension, string>> = {
  count: 'Count / packaging',
  mass: 'Mass (kg)',
  volume: 'Volume (L)',
  length: 'Length (m)',
  area: 'Area (m²)',
};

/** MUST match the `public.stock_movement_type` enum. */
export const MOVEMENT_TYPES = [
  'opening',
  'adjustment',
  'transfer_in',
  'transfer_out',
  'purchase',
  'purchase_return',
  'sale',
  'sale_return',
  'production_in',
  'production_out',
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];
export const MOVEMENT_LABELS: Readonly<Record<MovementType, string>> = {
  opening: 'Opening',
  adjustment: 'Adjustment',
  transfer_in: 'Transfer in',
  transfer_out: 'Transfer out',
  purchase: 'Purchase',
  purchase_return: 'Purchase return',
  sale: 'Sale',
  sale_return: 'Sale return',
  production_in: 'Production in',
  production_out: 'Production out',
};

/** MUST match the `public.production_status` enum. */
export const PRODUCTION_STATUSES = ['draft', 'completed', 'reversed'] as const;
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];
export const PRODUCTION_STATUS_LABELS: Readonly<Record<ProductionStatus, string>> = {
  draft: 'Draft',
  completed: 'Completed',
  reversed: 'Reversed',
};

export const PARTY_TAX_STATUSES = ['registered', 'unregistered'] as const;
export type PartyTaxStatus = (typeof PARTY_TAX_STATUSES)[number];

/** Bulk import limits (mirrored in public.import_products). */
export const IMPORT_MAX_ROWS = 5000;
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** Page sizes offered by data tables. */
export const PAGE_SIZES = [10, 25, 50, 100] as const;

/** MUST match public.tax_kind / tax_treatment / tax_applies_to enums. */
export const TAX_KINDS = ['percentage', 'per_unit'] as const;
export type TaxKind = (typeof TAX_KINDS)[number];
export const TAX_TREATMENTS = ['added', 'withheld'] as const;
export type TaxTreatment = (typeof TAX_TREATMENTS)[number];
export const TAX_APPLIES_TO = ['sales', 'purchases', 'both'] as const;
export type TaxAppliesTo = (typeof TAX_APPLIES_TO)[number];

/** MUST match public.invoice_kind / invoice_status. */
export const INVOICE_KINDS = [
  'sale',
  'purchase',
  'quotation',
  'credit_note',
  'debit_note',
] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];
export const INVOICE_STATUSES = [
  'draft',
  'posted',
  'partially_paid',
  'paid',
  'cancelled',
  'converted',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_KIND_LABELS: Readonly<Record<InvoiceKind, string>> = {
  sale: 'Sales invoice',
  purchase: 'Purchase invoice',
  quotation: 'Quotation',
  credit_note: 'Credit note',
  debit_note: 'Debit note',
};
export const INVOICE_STATUS_LABELS: Readonly<Record<InvoiceStatus, string>> = {
  draft: 'Draft',
  posted: 'Posted',
  partially_paid: 'Partly paid',
  paid: 'Paid',
  cancelled: 'Cancelled',
  converted: 'Converted',
};
/** Roles that may write each kind (mirrors public.invoice_roles). */
export const INVOICE_CAPABILITY: Readonly<Record<InvoiceKind, 'sales.write' | 'purchases.write'>> =
  {
    sale: 'sales.write',
    quotation: 'sales.write',
    credit_note: 'sales.write',
    purchase: 'purchases.write',
    debit_note: 'purchases.write',
  };

// MUST match public.payment_direction / payment_method (migration 0013)
export const PAYMENT_DIRECTIONS = ['receipt', 'payment'] as const;
export type PaymentDirection = (typeof PAYMENT_DIRECTIONS)[number];
export const PAYMENT_METHODS = [
  'cash',
  'bank_transfer',
  'cheque',
  'online',
  'card',
  'other',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethod, string>> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  cheque: 'Cheque',
  online: 'Online / wallet',
  card: 'Card',
  other: 'Other',
};
export const PAYMENT_DIRECTION_LABELS: Readonly<Record<PaymentDirection, string>> = {
  receipt: 'Receipt',
  payment: 'Supplier payment',
};

/** Provinces as FBR Digital Invoicing expects them (reference API: provinces). */
export const PROVINCES = [
  'PUNJAB',
  'SINDH',
  'KHYBER PAKHTUNKHWA',
  'BALOCHISTAN',
  'CAPITAL TERRITORY',
  'GILGIT BALTISTAN',
  'AZAD JAMMU AND KASHMIR',
] as const;
export type Province = (typeof PROVINCES)[number];
export const PROVINCE_LABELS: Readonly<Record<Province, string>> = {
  PUNJAB: 'Punjab',
  SINDH: 'Sindh',
  'KHYBER PAKHTUNKHWA': 'Khyber Pakhtunkhwa',
  BALOCHISTAN: 'Balochistan',
  'CAPITAL TERRITORY': 'Islamabad Capital Territory',
  'GILGIT BALTISTAN': 'Gilgit-Baltistan',
  'AZAD JAMMU AND KASHMIR': 'Azad Jammu & Kashmir',
};
