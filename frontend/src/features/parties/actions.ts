'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { appError, entityIdSchema, partySchema, type PartyData } from '@erp/shared';
import { decimalRow } from '@/lib/db';
import { ilikeTerm } from '@/lib/list';
import { ActionError, orgAction, unwrap } from '@/lib/safe-action';

function row(d: PartyData) {
  return {
    code: d.code ?? null,
    name: d.name,
    legal_name: d.legalName ?? null,
    is_customer: d.isCustomer,
    is_supplier: d.isSupplier,
    tax_status: d.taxStatus,
    ntn: d.ntn ?? null,
    strn: d.strn ?? null,
    cnic: d.cnic ?? null,
    contact_person: d.contactPerson ?? null,
    phone: d.phone ?? null,
    email: d.email ?? null,
    address: { line1: d.addressLine, city: d.city, province: d.province },
    credit_limit: d.creditLimit ?? null,
    payment_terms_days: d.paymentTermsDays,
    opening_balance: d.openingBalance,
    opening_balance_direction: d.openingBalanceDirection,
    opening_balance_date: d.openingBalanceDate ?? null,
    notes: d.notes ?? null,
  };
}

function revalidate() {
  revalidatePath('/[orgSlug]/customers', 'layout');
  revalidatePath('/[orgSlug]/suppliers', 'layout');
}

const conflict = (code?: string) =>
  code === '23505'
    ? new ActionError(
        appError('CONFLICT', 'That code is already used.', { code: ['Already used'] }),
      )
    : null;

export const createParty = orgAction(
  { name: 'parties.create', capability: 'parties.write' },
  partySchema,
  async (d, { supabase }) => {
    const { data, error } = await supabase
      .from('parties')
      .insert(decimalRow({ ...row(d), organization_id: d.organizationId }))
      .select('id')
      .single();
    const c = conflict(error?.code);
    if (c) throw c;
    const r = unwrap({ data, error });
    revalidate();
    return { id: r.id };
  },
);

export const updateParty = orgAction(
  { name: 'parties.update', capability: 'parties.write' },
  partySchema.and(z.object({ id: z.uuid() })),
  async ({ id, ...d }, { supabase }) => {
    const { data, error } = await supabase
      .from('parties')
      .update(decimalRow(row(d)))
      .eq('id', id)
      .eq('organization_id', d.organizationId)
      .select('id');
    const c = conflict(error?.code);
    if (c) throw c;
    if (unwrap({ data, error }).length === 0)
      throw new ActionError(appError('FORBIDDEN', 'You cannot edit this record.'));
    revalidate();
    return { id };
  },
);

export const setPartyArchived = orgAction(
  { name: 'parties.archive', capability: 'parties.write' },
  entityIdSchema.extend({ archived: z.boolean() }),
  async ({ organizationId, id, archived }, { supabase }) => {
    unwrap(
      await supabase
        .from('parties')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', id)
        .eq('organization_id', organizationId),
    );
    revalidate();
    return { ok: true as const };
  },
);

/** Party search for pickers / command palette. */
export const searchParties = orgAction(
  { name: 'parties.search' },
  z.object({
    organizationId: z.uuid(),
    q: z.string().trim().max(100),
    role: z.enum(['customer', 'supplier']).optional(),
  }),
  async ({ organizationId, q, role }, { supabase }) => {
    let query = supabase
      .from('parties')
      .select(
        'id, code, name, is_customer, is_supplier, tax_status, payment_terms_days, credit_limit',
      )
      .eq('organization_id', organizationId)
      .is('archived_at', null)
      .order('name')
      .limit(8);
    if (q)
      query = query.or(
        `name.ilike.${ilikeTerm(q)},code.ilike.${ilikeTerm(q)},ntn.ilike.${ilikeTerm(q)}`,
      );
    if (role) query = query.eq(role === 'customer' ? 'is_customer' : 'is_supplier', true);
    return unwrap(await query);
  },
);
