'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  appError,
  cancelInvoiceSchema,
  fromPostgresError,
  invoiceIdSchema,
  invoiceSchema,
  returnNoteSchema,
  type TaxSpec,
} from '@erp/shared';
import { ActionError, authedAction, orgAction, unwrap } from '@/lib/safe-action';
import type { ServerSupabase } from '@/lib/supabase/server';

function revalidate() {
  for (const s of [
    'sales',
    'purchases',
    'quotations',
    'inventory',
    'products',
    'customers',
    'suppliers',
  ]) {
    revalidatePath(`/[orgSlug]/${s}`, 'layout');
  }
}

/** Postgres messages from our RPCs are written for users; keep them, map the code. */
function rpcError(e: { code?: string; message?: string }): ActionError {
  if (e.code === '23505') {
    return new ActionError(
      appError('CONFLICT', 'This supplier invoice number is already entered.', {
        supplierReference: ['Already used for this supplier'],
      }),
    );
  }
  const mapped = fromPostgresError(e);
  return new ActionError(
    mapped.code === 'INTERNAL' ? mapped : { ...mapped, message: e.message ?? mapped.message },
  );
}

async function assertMember(supabase: ServerSupabase, organizationId: string) {
  const { data } = await supabase.rpc('current_org_role', { p_org_id: organizationId });
  if (!data)
    throw new ActionError(appError('FORBIDDEN', 'You are not a member of this organization.'));
}

/** Save a draft (create or update). The database recomputes taxes and totals. */
export const saveInvoice = authedAction(
  { name: 'invoices.save' },
  invoiceSchema,
  async (d, { supabase }) => {
    await assertMember(supabase, d.organizationId);
    const { data, error } = await supabase.rpc('save_invoice', { p_payload: d });
    if (error) throw rpcError(error);
    revalidate();
    return { id: data.id };
  },
);

/** Post: number, stock, frozen taxes — atomic in the database. Never optimistic. */
export const postInvoice = orgAction(
  { name: 'invoices.post' },
  invoiceIdSchema,
  async ({ id }, { supabase }) => {
    const { data, error } = await supabase.rpc('post_invoice', { p_invoice_id: id });
    if (error) throw rpcError(error);
    revalidate();
    return { id: data.id, number: data.number };
  },
);

export const deleteInvoiceDraft = orgAction(
  { name: 'invoices.delete' },
  invoiceIdSchema,
  async ({ id }, { supabase }) => {
    const { error } = await supabase.rpc('delete_invoice_draft', { p_invoice_id: id });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);

export const createReturnNote = orgAction(
  { name: 'invoices.return' },
  returnNoteSchema,
  async ({ id, lines, reason }, { supabase }) => {
    const { data, error } = await supabase.rpc('create_return_note', {
      p_invoice_id: id,
      p_lines: lines.filter((l) => Number(l.qty) > 0),
      ...(reason && { p_reason: reason }),
    });
    if (error) throw rpcError(error);
    revalidate();
    return { id: data.id };
  },
);

export const cancelInvoice = orgAction(
  { name: 'invoices.cancel' },
  cancelInvoiceSchema,
  async ({ id, reason }, { supabase }) => {
    const { error } = await supabase.rpc('cancel_invoice', { p_invoice_id: id, p_reason: reason });
    if (error) throw rpcError(error);
    revalidate();
    return { ok: true as const };
  },
);

export const convertQuotation = orgAction(
  { name: 'invoices.convert' },
  invoiceIdSchema,
  async ({ id }, { supabase }) => {
    const { data, error } = await supabase.rpc('convert_quotation', { p_quotation_id: id });
    if (error) throw rpcError(error);
    revalidate();
    return { id: data.id };
  },
);

/** Tax rules in force for a product / party / date, as specs for computeTaxLine() (live editor totals). */
export const getLineTaxSpecs = orgAction(
  { name: 'invoices.taxSpecs' },
  z.object({
    organizationId: z.uuid(),
    productId: z.uuid(),
    partyId: z.uuid(),
    kind: z.enum(['sale', 'purchase', 'quotation', 'credit_note', 'debit_note']),
    date: z.iso.date(),
  }),
  async (d, { supabase }) => {
    const data = unwrap(
      await supabase.rpc('invoice_line_tax_specs', {
        p_org_id: d.organizationId,
        p_product_id: d.productId,
        p_party_id: d.partyId,
        p_kind: d.kind,
        p_date: d.date,
      }),
    );
    return data as unknown as TaxSpec[];
  },
);

/** Outstanding balance for credit-limit warnings. */
export const getPartyOutstanding = orgAction(
  { name: 'invoices.outstanding' },
  z.object({ organizationId: z.uuid(), partyId: z.uuid() }),
  async ({ partyId }, { supabase }) => {
    const data = unwrap(await supabase.rpc('party_outstanding', { p_party_id: partyId }));
    return { outstanding: String(data) };
  },
);
