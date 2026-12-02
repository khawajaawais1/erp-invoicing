import { z } from 'zod';
import { dec } from '../money';
import { PAYMENT_DIRECTIONS, PAYMENT_METHODS } from '../constants';
import { decimalString, optionalText, uuid } from './common';

const money = decimalString({ min: 0, dp: 2 });
const optionalMoney = z
  .union([money, z.literal('')])
  .optional()
  .transform((v) => v || '0');

export const allocationSchema = z.object({ invoiceId: uuid, amount: optionalMoney });

/** Payload for public.record_payment. */
export const paymentSchema = z
  .object({
    organizationId: uuid,
    direction: z.enum(PAYMENT_DIRECTIONS),
    partyId: uuid,
    paymentDate: z.iso.date(),
    method: z.enum(PAYMENT_METHODS).default('bank_transfer'),
    reference: optionalText(100),
    bankAccount: optionalText(100),
    amount: optionalMoney,
    withheldAmount: optionalMoney,
    notes: optionalText(2000),
    allocations: z.array(allocationSchema).max(500).default([]),
  })
  .superRefine((d, ctx) => {
    const total = dec(d.amount).plus(d.withheldAmount);
    if (total.lte(0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Enter the amount received or paid',
      });
    }
    const allocated = d.allocations.reduce((s, a) => s.plus(a.amount), dec(0));
    if (allocated.gt(total)) {
      ctx.addIssue({
        code: 'custom',
        path: ['allocations'],
        message: `Allocated ${allocated.toFixed(2)} is more than the payment (${total.toFixed(2)})`,
      });
    }
  });
export type PaymentInput = z.input<typeof paymentSchema>;

export const allocatePaymentSchema = z.object({
  organizationId: uuid,
  id: uuid,
  allocations: z
    .array(allocationSchema)
    .min(1)
    .refine((a) => a.some((x) => dec(x.amount).gt(0)), 'Enter an amount to allocate'),
});

export const voidPaymentSchema = z.object({
  organizationId: uuid,
  id: uuid,
  reason: z.string().trim().min(3, 'Enter a reason').max(500),
});

/** Split `total` over open invoices, oldest due first. Returns amounts as 2dp strings. */
export function autoAllocate(
  total: string,
  invoices: readonly { id: string; balance: string | number }[],
): Record<string, string> {
  let left = dec(total);
  const out: Record<string, string> = {};
  for (const inv of invoices) {
    const bal = dec(inv.balance);
    if (left.lte(0) || bal.lte(0)) {
      out[inv.id] = '';
      continue;
    }
    const take = bal.lt(left) ? bal : left;
    out[inv.id] = take.toFixed(2);
    left = left.minus(take);
  }
  return out;
}
