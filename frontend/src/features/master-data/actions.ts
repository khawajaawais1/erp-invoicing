'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  appError,
  brandSchema,
  can,
  categorySchema,
  entityIdSchema,
  hsCodeSchema,
  unitSchema,
  warehouseSchema,
  type Capability,
} from '@erp/shared';
import { decimalRow } from '@/lib/db';
import { ActionError, orgAction, unwrap } from '@/lib/safe-action';
import type { ServerSupabase } from '@/lib/supabase/server';

type LookupTable = 'units' | 'categories' | 'brands' | 'hs_codes' | 'warehouses';
const withId = { id: z.uuid().optional() };

function done() {
  revalidatePath('/[orgSlug]/master-data', 'page');
  revalidatePath('/[orgSlug]/products', 'layout');
  return { ok: true as const };
}

async function save(
  supabase: ServerSupabase,
  table: LookupTable,
  organizationId: string,
  id: string | undefined,
  row: Record<string, unknown>,
) {
  // Table name is a closed union; rows are built from validated Zod output.
  const q = supabase.from(table);
  const res = id
    ? await q
        .update(decimalRow(row))
        .eq('id', id)
        .eq('organization_id', organizationId)
        .select('id')
    : await q.insert(decimalRow({ ...row, organization_id: organizationId })).select('id');
  const rows = unwrap(res) as { id: string }[];
  if (rows.length === 0)
    throw new ActionError(appError('FORBIDDEN', 'You cannot edit this record.'));
  return rows[0]?.id ?? '';
}

export const saveUnit = orgAction(
  { name: 'md.saveUnit', capability: 'masterData.write' },
  unitSchema.extend(withId),
  async ({ organizationId, id, ...d }, { supabase }) => {
    await save(supabase, 'units', organizationId, id, {
      code: d.code,
      name: d.name,
      dimension: d.dimension,
      factor: d.factor,
    });
    return done();
  },
);

export const saveCategory = orgAction(
  { name: 'md.saveCategory', capability: 'masterData.write' },
  categorySchema.extend(withId),
  async ({ organizationId, id, ...d }, { supabase }) => {
    if (id && d.parentId === id)
      throw new ActionError(appError('VALIDATION', 'A category cannot be its own parent.'));
    await save(supabase, 'categories', organizationId, id, {
      name: d.name,
      code: d.code ?? null,
      parent_id: d.parentId ?? null,
    });
    return done();
  },
);

export const saveBrand = orgAction(
  { name: 'md.saveBrand', capability: 'masterData.write' },
  brandSchema.extend(withId),
  async ({ organizationId, id, ...d }, { supabase }) => {
    await save(supabase, 'brands', organizationId, id, { name: d.name });
    return done();
  },
);

export const saveHsCode = orgAction(
  { name: 'md.saveHsCode', capability: 'hsCodes.write' },
  hsCodeSchema.extend(withId),
  async ({ organizationId, id, ...d }, { supabase }) => {
    await save(supabase, 'hs_codes', organizationId, id, {
      code: d.code,
      description: d.description,
      default_tax_rate: d.defaultTaxRate ?? null,
      default_tax_category: d.defaultTaxCategory,
      uom_code: d.uomCode ?? null,
    });
    return done();
  },
);

export const saveWarehouse = orgAction(
  { name: 'md.saveWarehouse', capability: 'masterData.write' },
  warehouseSchema.extend(withId),
  async ({ organizationId, id, ...d }, { supabase }) => {
    if (d.isDefault) {
      // Only one default: clear the old one first (same request, same RLS).
      unwrap(
        await supabase
          .from('warehouses')
          .update({ is_default: false })
          .eq('organization_id', organizationId)
          .eq('is_default', true),
      );
    }
    await save(supabase, 'warehouses', organizationId, id, {
      code: d.code,
      name: d.name,
      address: d.address ?? null,
      is_default: d.isDefault,
    });
    return done();
  },
);

const lookupRef = entityIdSchema.extend({
  table: z.enum(['units', 'categories', 'brands', 'hs_codes', 'warehouses']),
});
const capabilityOf = (t: LookupTable): Capability =>
  t === 'hs_codes' ? 'hsCodes.write' : 'masterData.write';

/** Delete an unused lookup. Referenced rows fail with a clear "archive it instead" message. */
export const deleteLookup = orgAction(
  { name: 'md.delete' },
  lookupRef,
  async ({ organizationId, id, table }, { supabase, role }) => {
    if (!can(role, capabilityOf(table)))
      throw new ActionError(appError('FORBIDDEN', 'Your role does not allow this action.'));
    const { data, error } = await supabase
      .from(table)
      .delete()
      .eq('id', id)
      .eq('organization_id', organizationId)
      .select('id');
    if (error?.code === '23503') {
      throw new ActionError(
        appError('CONFLICT', 'This is used by other records. Archive it instead.'),
      );
    }
    if (error) throw new ActionError(appError('INTERNAL', 'Could not delete.'));
    if (data.length === 0)
      throw new ActionError(appError('FORBIDDEN', 'This record cannot be deleted.'));
    return done();
  },
);

/** Archive / restore any lookup (hidden from pickers, kept for history). */
export const setLookupArchived = orgAction(
  { name: 'md.archive' },
  lookupRef.extend({ archived: z.boolean() }),
  async ({ organizationId, id, table, archived }, { supabase, role }) => {
    if (!can(role, capabilityOf(table)))
      throw new ActionError(appError('FORBIDDEN', 'Your role does not allow this action.'));
    await save(supabase, table, organizationId, id, {
      archived_at: archived ? new Date().toISOString() : null,
    });
    return done();
  },
);
