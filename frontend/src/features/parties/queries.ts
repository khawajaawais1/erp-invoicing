import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { ilikeTerm, param, parseListQuery, rangeOf, type SearchParams } from '@/lib/list';

export type PartyKind = 'customers' | 'suppliers';
export const PARTY_SORTS = [
  'name',
  'code',
  'credit_limit',
  'opening_balance',
  'created_at',
] as const;

/** Filtered parties query shared by the list page and exports. */
export async function partyListQuery(
  organizationId: string,
  kind: PartyKind,
  sp: SearchParams,
  opts: { paged: boolean; limit?: number },
) {
  const supabase = await createClient();
  const q = parseListQuery(sp, PARTY_SORTS, 'name');
  const tax = param(sp, 'tax');
  let query = supabase
    .from('parties')
    .select(
      'id, code, name, legal_name, is_customer, is_supplier, tax_status, ntn, strn, cnic, contact_person, phone, email, address, credit_limit, opening_balance, opening_balance_direction, archived_at',
      { count: 'exact' },
    )
    .eq('organization_id', organizationId)
    .eq(kind === 'customers' ? 'is_customer' : 'is_supplier', true);
  if (q.status === 'active') query = query.is('archived_at', null);
  else if (q.status === 'archived') query = query.not('archived_at', 'is', null);
  if (tax === 'registered' || tax === 'unregistered') query = query.eq('tax_status', tax);
  if (q.q) {
    const t = ilikeTerm(q.q);
    query = query.or(
      `name.ilike.${t},code.ilike.${t},ntn.ilike.${t},strn.ilike.${t},cnic.ilike.${t},phone.ilike.${t},contact_person.ilike.${t}`,
    );
  }
  query = query.order(q.sort, { ascending: q.dir === 'asc' }).order('id');
  if (opts.paged) {
    const [from, to] = rangeOf(q);
    query = query.range(from, to);
  } else {
    query = query.limit(opts.limit ?? 10_000);
  }
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { rows: data, total: count ?? 0, q };
}

export type PartyRow = Awaited<ReturnType<typeof partyListQuery>>['rows'][number];

export async function getParty(organizationId: string, id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('parties')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
