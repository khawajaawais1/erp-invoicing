import { z } from 'zod';
import { PARTY_TAX_STATUSES, TAX_CATEGORIES, UNIT_DIMENSIONS } from '../constants';
import { decimalString, optionalText, requiredText, uuid } from './common';

const orgId = { organizationId: uuid };
const optionalUuid = z
  .union([uuid, z.literal('')])
  .optional()
  .transform((v) => v || undefined);
const optionalDecimal = (opts: Parameters<typeof decimalString>[0] = {}) =>
  z
    .union([decimalString(opts), z.literal('')])
    .optional()
    .transform((v) => v || undefined);

export const unitSchema = z.object({
  ...orgId,
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9.\-_/³²]{1,12}$/, '1–12 letters, digits or . - _ /'),
  name: requiredText(60),
  dimension: z.enum(UNIT_DIMENSIONS),
  factor: decimalString({ min: 0.000000000001, dp: 12 }),
});
export type UnitInput = z.input<typeof unitSchema>;

export const categorySchema = z.object({
  ...orgId,
  name: requiredText(80),
  code: optionalText(20),
  parentId: optionalUuid,
});
export type CategoryInput = z.input<typeof categorySchema>;

export const brandSchema = z.object({ ...orgId, name: requiredText(80) });
export type BrandInput = z.input<typeof brandSchema>;

export const hsCodeSchema = z.object({
  ...orgId,
  code: z
    .string()
    .trim()
    .regex(/^[0-9]{4}(\.?[0-9]{2}){0,3}$/, 'Format like 2902.3000 or 29023000'),
  description: requiredText(300),
  defaultTaxRate: optionalDecimal({ min: 0, max: 100, dp: 4 }),
  defaultTaxCategory: z.enum(TAX_CATEGORIES).default('standard'),
  uomCode: optionalText(40),
});
export type HsCodeInput = z.input<typeof hsCodeSchema>;

export const warehouseSchema = z.object({
  ...orgId,
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9\-_]{1,20}$/, '1–20 letters, digits, - or _'),
  name: requiredText(80),
  address: optionalText(300),
  isDefault: z.boolean().default(false),
});
export type WarehouseInput = z.input<typeof warehouseSchema>;

/** Generic id payload for archive / delete / restore actions. */
export const entityIdSchema = z.object({ ...orgId, id: uuid });

export const productSchema = z.object({
  ...orgId,
  sku: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9.\-_/]{1,40}$/, '1–40 letters, digits or . - _ /'),
  name: requiredText(200),
  description: optionalText(2000),
  barcode: optionalText(40).refine((v) => v === undefined || /^[A-Za-z0-9-]{4,40}$/.test(v), {
    error: '4–40 letters, digits or dashes',
  }),
  categoryId: optionalUuid,
  brandId: optionalUuid,
  hsCodeId: optionalUuid,
  baseUnitId: uuid,
  taxCategory: z.enum(TAX_CATEGORIES).default('standard'),
  saleRate: decimalString({ min: 0, dp: 4 }).default('0'),
  purchaseRate: decimalString({ min: 0, dp: 4 }).default('0'),
  retailPrice: optionalDecimal({ min: 0, dp: 4 }),
  reorderLevel: decimalString({ min: 0, dp: 6 }).default('0'),
  trackInventory: z.boolean().default(true),
});
export type ProductInput = z.input<typeof productSchema>;
export type ProductData = z.output<typeof productSchema>;

export const productUnitSchema = z.object({
  ...orgId,
  productId: uuid,
  id: optionalUuid,
  unitId: uuid,
  factor: decimalString({ min: 0.000001, dp: 12 }),
  barcode: optionalText(40),
  weightKg: optionalDecimal({ min: 0, dp: 6 }),
  volumeL: optionalDecimal({ min: 0, dp: 6 }),
  saleRate: optionalDecimal({ min: 0, dp: 4 }),
  purchaseRate: optionalDecimal({ min: 0, dp: 4 }),
  isDefaultSale: z.boolean().default(false),
  isDefaultPurchase: z.boolean().default(false),
});
export type ProductUnitInput = z.input<typeof productUnitSchema>;

const cnic = optionalText(15).refine(
  (v) => v === undefined || /^[0-9]{5}-?[0-9]{7}-?[0-9]$/.test(v),
  {
    error: 'Format 12345-1234567-1',
  },
);
const taxNo = optionalText(30).refine((v) => v === undefined || /^[A-Za-z0-9-]{3,30}$/.test(v), {
  error: 'Letters, digits and dashes only',
});

export const partySchema = z
  .object({
    ...orgId,
    code: optionalText(20).refine((v) => v === undefined || /^[A-Za-z0-9\-_]{1,20}$/.test(v), {
      error: 'Letters, digits, - or _',
    }),
    name: requiredText(200),
    legalName: optionalText(200),
    isCustomer: z.boolean().default(false),
    isSupplier: z.boolean().default(false),
    taxStatus: z.enum(PARTY_TAX_STATUSES).default('unregistered'),
    ntn: taxNo,
    strn: taxNo,
    cnic,
    contactPerson: optionalText(120),
    phone: optionalText(40),
    email: z
      .union([z.email('Enter a valid email').trim().toLowerCase(), z.literal('')])
      .optional()
      .transform((v) => v || undefined),
    city: optionalText(100),
    province: optionalText(40),
    addressLine: optionalText(300),
    creditLimit: optionalDecimal({ min: 0, dp: 4 }),
    paymentTermsDays: z.coerce
      .number()
      .int()
      .min(0, '0–365 days')
      .max(365, '0–365 days')
      .default(0),
    openingBalance: decimalString({ min: 0, dp: 4 }).default('0'),
    openingBalanceDirection: z.enum(['receivable', 'payable']).default('receivable'),
    openingBalanceDate: z
      .union([z.iso.date(), z.literal('')])
      .optional()
      .transform((v) => v || undefined),
    notes: optionalText(2000),
  })
  .refine((v) => v.isCustomer || v.isSupplier, {
    path: ['isCustomer'],
    error: 'Mark as customer, supplier or both',
  })
  .refine((v) => v.taxStatus === 'unregistered' || v.ntn || v.strn, {
    path: ['ntn'],
    error: 'Registered parties need an NTN or STRN',
  });
export type PartyInput = z.input<typeof partySchema>;
export type PartyData = z.output<typeof partySchema>;

const stockBase = {
  ...orgId,
  productId: uuid,
  unitId: uuid,
  date: z.iso.date().optional(),
};

export const openingStockSchema = z.object({
  ...stockBase,
  warehouseId: uuid,
  qty: decimalString({ min: 0.000001, dp: 6 }),
  unitCost: decimalString({ min: 0, dp: 4 }),
});
export type OpeningStockInput = z.input<typeof openingStockSchema>;

export const adjustStockSchema = z.object({
  ...stockBase,
  warehouseId: uuid,
  qty: decimalString({ dp: 6 }).refine((v) => Number(v) !== 0, 'Cannot be zero'),
  reason: requiredText(300),
  unitCost: optionalDecimal({ min: 0, dp: 4 }),
});
export type AdjustStockInput = z.input<typeof adjustStockSchema>;

export const transferStockSchema = z
  .object({
    ...stockBase,
    fromWarehouseId: uuid,
    toWarehouseId: uuid,
    qty: decimalString({ min: 0.000001, dp: 6 }),
    reason: optionalText(300),
  })
  .refine((v) => v.fromWarehouseId !== v.toWarehouseId, {
    path: ['toWarehouseId'],
    error: 'Choose a different warehouse',
  });
export type TransferStockInput = z.input<typeof transferStockSchema>;

/** Data table query state (URL search params). */
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  size: z.coerce
    .number()
    .int()
    .refine((n) => [10, 25, 50, 100].includes(n))
    .catch(25),
  sort: z
    .string()
    .regex(/^[a-z_]{1,40}$/)
    .optional()
    .catch(undefined),
  dir: z.enum(['asc', 'desc']).catch('asc'),
  q: z.string().trim().max(100).optional().catch(undefined),
  status: z.enum(['active', 'archived', 'all']).catch('active'),
});
export type ListQuery = z.output<typeof listQuerySchema>;
