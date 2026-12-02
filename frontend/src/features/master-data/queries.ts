import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';

/**
 * All lookup lists for an org (small tables; RLS-scoped). Used by product forms,
 * filters, import validation and the master-data screens.
 */
export const getLookups = cache(async (organizationId: string) => {
  const supabase = await createClient();
  const [units, categories, brands, hsCodes, warehouses] = await Promise.all([
    supabase
      .from('units')
      .select('id, code, name, dimension, factor, is_system, archived_at')
      .eq('organization_id', organizationId)
      .order('dimension')
      .order('factor'),
    supabase
      .from('categories')
      .select('id, name, code, parent_id, archived_at')
      .eq('organization_id', organizationId)
      .order('name'),
    supabase
      .from('brands')
      .select('id, name, archived_at')
      .eq('organization_id', organizationId)
      .order('name'),
    supabase
      .from('hs_codes')
      .select(
        'id, code, description, default_tax_rate, default_tax_category, uom_code, archived_at',
      )
      .eq('organization_id', organizationId)
      .order('code'),
    supabase
      .from('warehouses')
      .select('id, code, name, address, is_default, archived_at')
      .eq('organization_id', organizationId)
      .order('is_default', { ascending: false })
      .order('name'),
  ]);
  for (const r of [units, categories, brands, hsCodes, warehouses])
    if (r.error) throw new Error(r.error.message);
  return {
    units: units.data ?? [],
    categories: categories.data ?? [],
    brands: brands.data ?? [],
    hsCodes: hsCodes.data ?? [],
    warehouses: warehouses.data ?? [],
  };
});

export type Lookups = Awaited<ReturnType<typeof getLookups>>;

/** Only non-archived entries (for pickers). */
export function activeLookups(l: Lookups): Lookups {
  const active = <T extends { archived_at: string | null }>(xs: T[]) =>
    xs.filter((x) => !x.archived_at);
  return {
    units: active(l.units),
    categories: active(l.categories),
    brands: active(l.brands),
    hsCodes: active(l.hsCodes),
    warehouses: active(l.warehouses),
  };
}
