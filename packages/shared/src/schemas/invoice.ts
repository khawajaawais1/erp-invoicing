import { z } from 'zod';
import { INVOICE_KINDS } from '../constants';
import { decimalString, optionalText, uuid } from './common';

const optionalUuid = z
  .union([uuid, z.literal('')])
  .optional()
  .transform((v) => v || undefined);
const optionalDate = z
  .union([z.iso.date(), z.literal('')])
  .optional()
  .transform((v) => v || undefined);

export const invoiceLineSchema = z.object({
  productId: uuid,
  unitId: uuid,
  qty: decimalString({ min: 0.000001, dp: 6 }),
  rate: decimalString({ min: 0, dp: 4 }),
  discount: z
    .union([decimalString({ min: 0, dp: 4 }), z.literal('')])
    .optional()
    .transform((v) => v || '0'),
  description: optionalText(500),
  originalLineId: optionalUuid,
});
export type InvoiceLineInput = z.input<typeof invoiceLineSchema>;

/** Payload for public.save_invoice (drafts). Returns are created from the original document. */
export const invoiceSchema = z.object({
  organizationId: uuid,
  id: optionalUuid,
  kind: z.enum(INVOICE_KINDS),
  partyId: uuid,
  warehouseId: optionalUuid,
  docDate: z.iso.date(),
  dueDate: optionalDate,
  priceIncludesTax: z.boolean().default(false),
  supplierReference: optionalText(60),
  notes: optionalText(2000),
  terms: optionalText(2000),
  lines: z.array(invoiceLineSchema).min(1, 'Add at least one line').max(500, 'At most 500 lines'),
});
export type InvoiceInput = z.input<typeof invoiceSchema>;

export const invoiceIdSchema = z.object({ organizationId: uuid, id: uuid });

export const returnNoteSchema = z.object({
  organizationId: uuid,
  id: uuid,
  reason: optionalText(500),
  lines: z
    .array(z.object({ originalLineId: uuid, qty: decimalString({ min: 0, dp: 6 }) }))
    .refine((ls) => ls.some((l) => Number(l.qty) > 0), 'Enter a quantity to return'),
});
export type ReturnNoteInput = z.input<typeof returnNoteSchema>;

export const cancelInvoiceSchema = z.object({
  organizationId: uuid,
  id: uuid,
  reason: z.string().trim().min(3, 'Enter a reason').max(500),
});
