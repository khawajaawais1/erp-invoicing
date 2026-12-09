'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { LABEL_SIZE_KEYS, RECEIPT_WIDTHS } from '@erp/shared';
import { orgAction, unwrap } from '@/lib/safe-action';

const text = z.string().trim().max(2000, '2,000 characters max').default('');

export const saveDocumentSettings = orgAction(
  { name: 'org.documentSettings', capability: 'settings.manage' },
  z.object({
    organizationId: z.uuid(),
    saleTerms: text,
    quotationTerms: text,
    saleNotes: text,
    footer: text,
    bankDetails: text,
    receiptWidth: z.enum(RECEIPT_WIDTHS).default('80'),
    labelSize: z.enum(LABEL_SIZE_KEYS as [string, ...string[]]).default('50x25'),
  }),
  async ({ organizationId, ...d }, { supabase }) => {
    unwrap(await supabase.rpc('save_document_settings', { p_org_id: organizationId, p: d }));
    revalidatePath('/[orgSlug]/settings/documents', 'page');
    return { ok: true as const };
  },
);
