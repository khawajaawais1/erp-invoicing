'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  allocatePaymentSchema,
  fromPostgresError,
  paymentSchema,
  voidPaymentSchema,
} from '@erp/shared';
import { ActionError, orgAction } from '@/lib/safe-action';
import { openInvoices } from './queries';

function revalidate() {
  for (const s of ['payments', 'sales', 'purchases', 'customers', 'suppliers'])
    revalidatePath(`/[orgSlug]/${s}`, 'layout');
}

/** RPC messages are written for users; keep them and map the code. */
function rpcError(e: { code?: string; message?: string }): ActionError {
  const mapped = fromPostgresError(e);
  return new ActionError(
    mapped.code === 'INTERNAL' ? mapped : { ...mapped, message: e.message ?? mapped.message },
  );
}

export const recordPayment = orgAction(
  { name: 'payments.record' },
  paymentSchema,
  async (d, { supabase }) => {
    const { data, error } = await supabase.rpc('record_payment', {
      p: { ...d, allocations: d.allocations.filter((a) => Number(a.amount) > 0) },
    });
    if (error) throw rpcError(error);
    revalidate();
    return { id: data.id, number: data.number };
  },
);

export const allocatePayment = orgAction(
  { name: 'payments.allocate' },
  allocatePaymentSchema,
  async ({ id, allocations }, { supabase }) => {
    const { error } = await supabase.rpc('allocate_payment', {
      p_payment_id: id,
      p_allocations: allocations.filter((a) => Number(a.amount) > 0),
    });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);

export const voidPayment = orgAction(
  { name: 'payments.void' },
  voidPaymentSchema,
  async ({ id, reason }, { supabase }) => {
    const { error } = await supabase.rpc('void_payment', { p_payment_id: id, p_reason: reason });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);

export const getOpenInvoices = orgAction(
  { name: 'payments.openInvoices' },
  z.object({
    organizationId: z.uuid(),
    partyId: z.uuid(),
    direction: z.enum(['receipt', 'payment']),
  }),
  async ({ organizationId, partyId, direction }) =>
    openInvoices(organizationId, partyId, direction),
);
