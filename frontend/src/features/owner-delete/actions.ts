'use server';
import { revalidatePath } from 'next/cache';
import { appError, canDeleteEntries, deleteRecordSchema, fromPostgresError } from '@erp/shared';
import { ActionError, orgAction } from '@/lib/safe-action';

/** Owner-only: deletes any entry and undoes its effects (see delete_record). */
export const deleteRecord = orgAction(
  { name: 'entries.delete' },
  deleteRecordSchema,
  async ({ organizationId, kind, id }, { supabase, role }) => {
    if (!canDeleteEntries(role)) {
      throw new ActionError(appError('FORBIDDEN', 'Only the owner can delete entries.'));
    }
    const { error } = await supabase.rpc('delete_record', {
      p_org_id: organizationId,
      p_kind: kind,
      p_id: id,
    });
    if (error) {
      // Messages from delete_record are written for users; keep them.
      const mapped = fromPostgresError(error);
      throw new ActionError(
        mapped.code === 'INTERNAL'
          ? mapped
          : { ...mapped, message: error.message || mapped.message },
      );
    }
    revalidatePath('/[orgSlug]', 'layout');
    return { ok: true as const };
  },
);
