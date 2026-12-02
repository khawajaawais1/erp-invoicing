'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  appError,
  buildImportPreview,
  can,
  IMPORT_COLUMNS,
  IMPORT_MAX_BYTES,
  type ImportLookups,
  type ImportPreview,
} from '@erp/shared';
import { ActionError, orgAction, unwrap, type OrgCtx } from '@/lib/safe-action';
import { parseSpreadsheet } from './import-parse';

async function loadLookups(ctx: OrgCtx): Promise<ImportLookups> {
  const [units, hs, skus] = await Promise.all([
    ctx.supabase
      .from('units')
      .select('code')
      .eq('organization_id', ctx.organizationId)
      .is('archived_at', null),
    ctx.supabase
      .from('hs_codes')
      .select('code')
      .eq('organization_id', ctx.organizationId)
      .is('archived_at', null),
    ctx.supabase
      .from('products')
      .select('sku')
      .eq('organization_id', ctx.organizationId)
      .limit(100_000),
  ]);
  return {
    units: new Set(unwrap(units).map((u) => u.code.toLowerCase())),
    hsCodes: new Set(unwrap(hs).map((h) => h.code)),
    existingSkus: new Set(unwrap(skus).map((p) => p.sku.toLowerCase())),
  };
}

const previewInner = orgAction(
  { name: 'products.importPreview', capability: 'products.write', rateLimit: [20, 60_000] },
  z.object({
    organizationId: z.uuid(),
    file: z
      .instanceof(File, { error: 'Choose a file' })
      .refine((f) => f.size > 0, 'The file is empty')
      .refine((f) => f.size <= IMPORT_MAX_BYTES, 'File must be 5 MB or smaller')
      .refine((f) => /\.(csv|xlsx)$/i.test(f.name), 'Use a .csv or .xlsx file'),
  }),
  async ({ file }, ctx): Promise<ImportPreview> => {
    let records;
    try {
      records = await parseSpreadsheet(file);
    } catch {
      throw new ActionError(
        appError('VALIDATION', 'Could not read the file. Save it as .xlsx or .csv and try again.'),
      );
    }
    if (records.length === 0)
      throw new ActionError(appError('VALIDATION', 'No rows found below the header row.'));
    return buildImportPreview(records, await loadLookups(ctx));
  },
);

/** Step 1: parse and validate the uploaded file; nothing is saved. */
export async function previewProductImport(formData: FormData) {
  const organizationId = formData.get('organizationId');
  return previewInner({
    organizationId: typeof organizationId === 'string' ? organizationId : '',
    file: formData.get('file') as File,
  });
}

const rowSchema = z.object(
  Object.fromEntries(IMPORT_COLUMNS.map((c) => [c, z.string().max(2000).optional()])),
);

/** Step 2: save the valid rows atomically (all or nothing) via public.import_products. */
export const commitProductImport = orgAction(
  { name: 'products.importCommit', capability: 'products.write', rateLimit: [10, 60_000] },
  z.object({
    organizationId: z.uuid(),
    warehouseId: z.uuid().optional(),
    rows: z.array(rowSchema).min(1).max(5000),
  }),
  async ({ organizationId, warehouseId, rows }, ctx) => {
    if (
      !can(ctx.role, 'stock.adjust') &&
      rows.some((r) => r.opening_qty && Number(r.opening_qty) > 0)
    ) {
      throw new ActionError(
        appError(
          'FORBIDDEN',
          'Your role cannot record opening stock. Remove the opening quantities.',
        ),
      );
    }
    // Re-validate on the server: never trust the client-side preview.
    const check = buildImportPreview(rows, await loadLookups(ctx));
    const bad = check.rows.find((r) => r.errors.length > 0);
    if (bad)
      throw new ActionError(
        appError('VALIDATION', `Row ${String(bad.rowNumber)}: ${bad.errors[0] ?? 'invalid'}`),
      );

    const { data, error } = await ctx.supabase.rpc('import_products', {
      p_org_id: organizationId,
      p_rows: check.rows.map((r) => r.data),
      ...(warehouseId && { p_warehouse_id: warehouseId }),
    });
    if (error)
      throw new ActionError(
        appError(error.code === 'P0011' ? 'PLAN_LIMIT' : 'VALIDATION', error.message),
      );
    revalidatePath('/[orgSlug]/products', 'layout');
    revalidatePath('/[orgSlug]/inventory', 'layout');
    const r = data[0];
    return {
      created: r?.created ?? 0,
      updated: r?.updated ?? 0,
      openingMovements: r?.opening_movements ?? 0,
    };
  },
);
