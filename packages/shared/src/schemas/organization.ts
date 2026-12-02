import { z } from 'zod';
import {
  CURRENCIES,
  DEFAULT_CURRENCY,
  DEFAULT_FISCAL_YEAR_START_MONTH,
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  INVOICE_PREFIX_PATTERN,
  ORG_SLUG_PATTERN,
  RESERVED_SLUGS,
} from '../constants';
import { decimalString, optionalText, requiredText } from './common';

/** Pakistan NTN: 7 digits + optional check digit (e.g. 1234567-8). Lenient for other countries. */
const taxId = optionalText(30).refine((v) => v === undefined || /^[A-Za-z0-9-]{3,30}$/.test(v), {
  error: 'Letters, digits and dashes only',
});

export const addressSchema = z.object({
  line1: optionalText(200),
  line2: optionalText(200),
  city: optionalText(100),
  province: optionalText(100),
  postalCode: optionalText(20),
  country: optionalText(2).default('PK'),
  phone: optionalText(30),
  email: z
    .union([z.email().trim(), z.literal('')])
    .optional()
    .transform((v) => v || undefined),
});
export type Address = z.infer<typeof addressSchema>;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(ORG_SLUG_PATTERN, '3–40 chars: lowercase letters, digits and dashes')
  .refine((s) => !(RESERVED_SLUGS as readonly string[]).includes(s), 'This URL is reserved');

/** Onboarding wizard payload (logo is uploaded separately to Storage). */
export const onboardingSchema = z.object({
  name: requiredText(120),
  slug: slugSchema,
  legalName: optionalText(200),
  ntn: taxId,
  strn: taxId,
  address: addressSchema,
  currencyCode: z.enum(CURRENCIES).default(DEFAULT_CURRENCY),
  locale: z.string().trim().min(2).max(20).default(DEFAULT_LOCALE),
  timezone: z.string().trim().min(3).max(64).default(DEFAULT_TIMEZONE),
  fiscalYearStartMonth: z.coerce
    .number()
    .int()
    .min(1)
    .max(12)
    .default(DEFAULT_FISCAL_YEAR_START_MONTH),
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(INVOICE_PREFIX_PATTERN, '1–10 chars: A–Z, 0–9, dash')
    .default('INV'),
  defaultSalesTaxRate: decimalString({ min: 0, max: 100, dp: 4 }).default('18'),
  defaultFurtherTaxRate: decimalString({ min: 0, max: 100, dp: 4 }).default('4'),
});
export type OnboardingInput = z.input<typeof onboardingSchema>;
export type OnboardingData = z.output<typeof onboardingSchema>;

export const updateOrganizationSchema = onboardingSchema
  .omit({ slug: true, defaultSalesTaxRate: true, defaultFurtherTaxRate: true })
  .partial();
export type UpdateOrganizationInput = z.input<typeof updateOrganizationSchema>;

/** Derive a URL slug from a business name. */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}
