import 'server-only';
import { createClient } from '@/lib/supabase/server';

/** Tax types with their rules (RLS: members read; accountant+ write). */
export async function getTaxSetup(organizationId: string) {
  const supabase = await createClient();
  const [types, rules] = await Promise.all([
    supabase
      .from('tax_types')
      .select(
        'id, code, name, kind, treatment, applies_to, sort_order, is_active, in_base, on_gross, description',
      )
      .eq('organization_id', organizationId)
      .order('sort_order')
      .order('code'),
    supabase
      .from('tax_rules')
      .select(
        'id, tax_type_id, rate, amount_per_unit, unit_id, is_exempt, product_id, hs_code_id, tax_category, buyer_status, effective_from, effective_to, notes, units(code), products(sku, name), hs_codes(code, description)',
      )
      .eq('organization_id', organizationId)
      .order('effective_from', { ascending: false }),
  ]);
  if (types.error) throw new Error(types.error.message);
  if (rules.error) throw new Error(rules.error.message);
  return { types: types.data, rules: rules.data };
}

export type TaxSetup = Awaited<ReturnType<typeof getTaxSetup>>;
export type TaxTypeRow = TaxSetup['types'][number];
export type TaxRuleRow = TaxSetup['rules'][number];
