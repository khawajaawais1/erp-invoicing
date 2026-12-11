import { z } from 'zod';
import {
  PARTY_TAX_STATUSES,
  TAX_APPLIES_TO,
  TAX_CATEGORIES,
  TAX_KINDS,
  TAX_TREATMENTS,
} from '../constants';
import { decimalString, optionalText, requiredText, uuid } from './common';

const optionalUuid = z
  .union([uuid, z.literal('')])
  .optional()
  .transform((v) => v || undefined);
const optionalDecimal = (opts: Parameters<typeof decimalString>[0] = {}) =>
  z
    .union([decimalString(opts), z.literal('')])
    .optional()
    .transform((v) => v || undefined);
const optionalDate = z
  .union([z.iso.date(), z.literal('')])
  .optional()
  .transform((v) => v || undefined);

export const taxTypeSchema = z
  .object({
    organizationId: uuid,
    id: optionalUuid,
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_]{1,12}$/, '1–12 letters, digits or _'),
    name: requiredText(80),
    kind: z.enum(TAX_KINDS),
    treatment: z.enum(TAX_TREATMENTS).default('added'),
    appliesTo: z.enum(TAX_APPLIES_TO).default('both'),
    sortOrder: z.coerce.number().int().min(0).max(999).default(100),
    isActive: z.boolean().default(true),
    /** Later taxes are charged on value + this tax (e.g. sales tax on value incl. FED). */
    inBase: z.boolean().default(false),
    /** Charged on value + every tax before it (e.g. 0.5% advance income tax on value incl. sales tax). */
    onGross: z.boolean().default(false),
    description: optionalText(500),
  })
  .refine((d) => !d.inBase || d.treatment === 'added', {
    path: ['inBase'],
    error: 'Only a tax added to the invoice can be part of the base of other taxes',
  })
  .refine((d) => !d.onGross || d.kind === 'percentage', {
    path: ['onGross'],
    error: 'Only a percentage tax can be charged on the value including other taxes',
  });
export type TaxTypeInput = z.input<typeof taxTypeSchema>;

export const taxRuleSchema = z
  .object({
    organizationId: uuid,
    id: optionalUuid,
    taxTypeId: uuid,
    kind: z.enum(TAX_KINDS),
    isExempt: z.boolean().default(false),
    rate: optionalDecimal({ min: 0, max: 100, dp: 4 }),
    amountPerUnit: optionalDecimal({ min: 0, dp: 6 }),
    unitId: optionalUuid,
    productId: optionalUuid,
    hsCodeId: optionalUuid,
    taxCategory: z
      .union([z.enum(TAX_CATEGORIES), z.literal('')])
      .optional()
      .transform((v) => v || undefined),
    buyerStatus: z
      .union([z.enum(PARTY_TAX_STATUSES), z.literal('')])
      .optional()
      .transform((v) => v || undefined),
    effectiveFrom: z.iso.date({ error: 'Choose a start date' }),
    effectiveTo: optionalDate,
    notes: optionalText(500),
  })
  .refine((v) => v.isExempt || v.kind !== 'percentage' || v.rate !== undefined, {
    path: ['rate'],
    error: 'Enter a rate',
  })
  .refine((v) => v.isExempt || v.kind !== 'per_unit' || v.amountPerUnit !== undefined, {
    path: ['amountPerUnit'],
    error: 'Enter an amount',
  })
  .refine((v) => v.isExempt || v.kind !== 'per_unit' || v.unitId !== undefined, {
    path: ['unitId'],
    error: 'Choose the unit',
  })
  .refine((v) => !v.effectiveTo || v.effectiveTo >= v.effectiveFrom, {
    path: ['effectiveTo'],
    error: 'Must be on or after the start date',
  });
export type TaxRuleInput = z.input<typeof taxRuleSchema>;

export const changeTaxRateSchema = z.object({
  organizationId: uuid,
  ruleId: uuid,
  from: z.iso.date({ error: 'Choose a date' }),
  isExempt: z.boolean().default(false),
  rate: optionalDecimal({ min: 0, max: 100, dp: 4 }),
  amountPerUnit: optionalDecimal({ min: 0, dp: 6 }),
});
export type ChangeTaxRateInput = z.input<typeof changeTaxRateSchema>;

export const taxPreviewSchema = z.object({
  organizationId: uuid,
  productId: uuid,
  unitId: uuid,
  qty: decimalString({ dp: 6 }).refine((v) => Number(v) !== 0, 'Cannot be zero'),
  rate: decimalString({ min: 0, dp: 4 }),
  discount: decimalString({ min: 0, dp: 4 }).default('0'),
  inclusive: z.boolean().default(false),
  buyerStatus: z.enum(PARTY_TAX_STATUSES).default('registered'),
  docKind: z.enum(['sale', 'purchase']).default('sale'),
  date: z.iso.date(),
});
export type TaxPreviewInput = z.input<typeof taxPreviewSchema>;
