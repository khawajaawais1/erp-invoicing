'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { fromPostgresError } from '@erp/shared';
import { ActionError, orgAction } from '@/lib/safe-action';

const month = z.string().regex(/^\d{4}-\d{2}-01$/, 'Invalid month');

function rpcError(e: { code?: string; message?: string }): ActionError {
  const mapped = fromPostgresError(e);
  return new ActionError(
    mapped.code === 'INTERNAL' ? mapped : { ...mapped, message: e.message ?? mapped.message },
  );
}

export const closePeriod = orgAction(
  { name: 'periods.close', capability: 'settings.manage' },
  z.object({ organizationId: z.uuid(), month, notes: z.string().trim().max(2000).default('') }),
  async ({ organizationId, month: m, notes }, { supabase }) => {
    const { error } = await supabase.rpc('close_period', {
      p_org_id: organizationId,
      p_month: m,
      p_notes: notes,
    });
    if (error) throw rpcError(error);
    revalidatePath('/[orgSlug]', 'layout');
    return { ok: true as const };
  },
);

export const reopenPeriod = orgAction(
  { name: 'periods.reopen', capability: 'settings.manage' },
  z.object({
    organizationId: z.uuid(),
    month,
    reason: z.string().trim().min(3, 'Enter a reason').max(500),
  }),
  async ({ organizationId, month: m, reason }, { supabase }) => {
    const { error } = await supabase.rpc('reopen_period', {
      p_org_id: organizationId,
      p_month: m,
      p_reason: reason,
    });
    if (error) throw rpcError(error);
    revalidatePath('/[orgSlug]', 'layout');
    return { ok: true as const };
  },
);
