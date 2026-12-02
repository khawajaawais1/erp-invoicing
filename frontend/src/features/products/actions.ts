'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  appError,
  entityIdSchema,
  productSchema,
  productUnitSchema,
  UPLOAD_LIMITS,
} from '@erp/shared';
import { IMAGE_EXT, sniffImageType } from '@/lib/files';
import { decimalRow } from '@/lib/db';
import { ilikeTerm } from '@/lib/list';
import { ActionError, orgAction, unwrap } from '@/lib/safe-action';

function revalidate() {
  revalidatePath('/[orgSlug]/products', 'layout');
  revalidatePath('/[orgSlug]/inventory', 'layout');
}

function productRow(d: z.output<typeof productSchema>) {
  return {
    sku: d.sku,
    name: d.name,
    description: d.description ?? null,
    barcode: d.barcode ?? null,
    category_id: d.categoryId ?? null,
    brand_id: d.brandId ?? null,
    hs_code_id: d.hsCodeId ?? null,
    base_unit_id: d.baseUnitId,
    tax_category: d.taxCategory,
    sale_rate: d.saleRate,
    purchase_rate: d.purchaseRate,
    retail_price: d.retailPrice ?? null,
    reorder_level: d.reorderLevel,
    track_inventory: d.trackInventory,
  };
}

export const createProduct = orgAction(
  { name: 'products.create', capability: 'products.write' },
  productSchema,
  async (input, { supabase }) => {
    const { data, error } = await supabase
      .from('products')
      .insert(decimalRow({ ...productRow(input), organization_id: input.organizationId }))
      .select('id')
      .single();
    if (error?.code === '23505') {
      throw new ActionError(
        appError('CONFLICT', 'SKU or barcode already used.', {
          sku: ['This SKU or barcode is already used'],
        }),
      );
    }
    const row = unwrap({ data, error });
    revalidate();
    return { id: row.id };
  },
);

export const updateProduct = orgAction(
  { name: 'products.update', capability: 'products.write' },
  productSchema.extend({ id: z.uuid() }),
  async ({ id, ...input }, { supabase }) => {
    const { data, error } = await supabase
      .from('products')
      .update(decimalRow(productRow(input)))
      .eq('id', id)
      .eq('organization_id', input.organizationId)
      .select('id');
    if (error?.code === '23505') {
      throw new ActionError(
        appError('CONFLICT', 'SKU or barcode already used.', {
          sku: ['This SKU or barcode is already used'],
        }),
      );
    }
    if (unwrap({ data, error }).length === 0)
      throw new ActionError(appError('FORBIDDEN', 'You cannot edit this product.'));
    revalidate();
    return { id };
  },
);

export const setProductArchived = orgAction(
  { name: 'products.archive', capability: 'products.write' },
  entityIdSchema.extend({ archived: z.boolean() }),
  async ({ organizationId, id, archived }, { supabase }) => {
    unwrap(
      await supabase
        .from('products')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', id)
        .eq('organization_id', organizationId),
    );
    revalidate();
    return { ok: true as const };
  },
);

/** Add or edit a packaging unit (e.g. drum = 200 L). */
export const saveProductUnit = orgAction(
  { name: 'products.saveUnit', capability: 'products.write' },
  productUnitSchema,
  async ({ organizationId, productId, id, ...d }, { supabase }) => {
    // Only one default sale / purchase unit per product.
    if (d.isDefaultSale) {
      unwrap(
        await supabase
          .from('product_units')
          .update({ is_default_sale: false })
          .eq('product_id', productId)
          .eq('is_default_sale', true),
      );
    }
    if (d.isDefaultPurchase) {
      unwrap(
        await supabase
          .from('product_units')
          .update({ is_default_purchase: false })
          .eq('product_id', productId)
          .eq('is_default_purchase', true),
      );
    }
    const row = {
      unit_id: d.unitId,
      factor: d.factor,
      barcode: d.barcode ?? null,
      weight_kg: d.weightKg ?? null,
      volume_l: d.volumeL ?? null,
      sale_rate: d.saleRate ?? null,
      purchase_rate: d.purchaseRate ?? null,
      is_default_sale: d.isDefaultSale,
      is_default_purchase: d.isDefaultPurchase,
    };
    const res = id
      ? await supabase
          .from('product_units')
          .update(decimalRow(row))
          .eq('id', id)
          .eq('organization_id', organizationId)
          .select('id')
      : await supabase
          .from('product_units')
          .insert(decimalRow({ ...row, organization_id: organizationId, product_id: productId }))
          .select('id');
    if (res.error?.code === '23505') {
      throw new ActionError(
        appError('CONFLICT', 'This unit is already set up for the product.', {
          unitId: ['Already added'],
        }),
      );
    }
    unwrap(res);
    revalidate();
    return { ok: true as const };
  },
);

export const deleteProductUnit = orgAction(
  { name: 'products.deleteUnit', capability: 'products.write' },
  entityIdSchema,
  async ({ organizationId, id }, { supabase }) => {
    unwrap(
      await supabase
        .from('product_units')
        .delete()
        .eq('id', id)
        .eq('organization_id', organizationId),
    );
    revalidate();
    return { ok: true as const };
  },
);

const imageSchema = z.object({
  organizationId: z.uuid(),
  productId: z.uuid(),
  file: z
    .instanceof(File)
    .refine(
      (f) => f.size > 0 && f.size <= UPLOAD_LIMITS.logo.maxBytes,
      'Image must be 1 MB or smaller',
    )
    .refine(
      (f) => (UPLOAD_LIMITS.logo.mimeTypes as readonly string[]).includes(f.type),
      'Use PNG, JPEG or WebP',
    ),
});

const uploadImageInner = orgAction(
  { name: 'products.uploadImage', capability: 'products.write', rateLimit: [20, 60_000] },
  imageSchema,
  async ({ organizationId, productId, file }, { supabase }) => {
    const sniffed = await sniffImageType(file);
    if (!sniffed || sniffed !== file.type)
      throw new ActionError(appError('VALIDATION', 'File content is not a valid image.'));
    const path = `${organizationId}/products/${productId}-${String(Date.now())}.${IMAGE_EXT[sniffed] ?? 'img'}`;
    const { error } = await supabase.storage
      .from('org-assets')
      .upload(path, file, { contentType: sniffed, cacheControl: '31536000' });
    if (error) throw new ActionError(appError('FORBIDDEN', 'Could not upload the image.'));
    const { data: prev } = await supabase
      .from('products')
      .select('image_path')
      .eq('id', productId)
      .single();
    unwrap(
      await supabase
        .from('products')
        .update({ image_path: path })
        .eq('id', productId)
        .eq('organization_id', organizationId),
    );
    if (prev?.image_path) await supabase.storage.from('org-assets').remove([prev.image_path]);
    revalidate();
    return { path };
  },
);

export async function uploadProductImage(formData: FormData) {
  const organizationId = formData.get('organizationId');
  const productId = formData.get('productId');
  return uploadImageInner({
    organizationId: typeof organizationId === 'string' ? organizationId : '',
    productId: typeof productId === 'string' ? productId : '',
    file: formData.get('file') as File,
  });
}

/** Product search for pickers and the command palette. */
export const searchProducts = orgAction(
  { name: 'products.search' },
  z.object({
    organizationId: z.uuid(),
    q: z.string().trim().max(100),
    trackedOnly: z.boolean().default(false),
  }),
  async ({ organizationId, q, trackedOnly }, { supabase }) => {
    let query = supabase
      .from('products')
      .select(
        'id, sku, name, base_unit_id, track_inventory, sale_rate, purchase_rate, product_units(unit_id, factor, is_base, units(code))',
      )
      .eq('organization_id', organizationId)
      .is('archived_at', null)
      .order('name')
      .limit(12);
    if (q)
      query = query.or(
        `name.ilike.${ilikeTerm(q)},sku.ilike.${ilikeTerm(q)},barcode.ilike.${ilikeTerm(q)}`,
      );
    if (trackedOnly) query = query.eq('track_inventory', true);
    const rows = unwrap(await query);
    return rows.map((r) => ({
      id: r.id,
      sku: r.sku,
      name: r.name,
      saleRate: r.sale_rate,
      purchaseRate: r.purchase_rate,
      units: r.product_units
        .map((u) => ({
          unitId: u.unit_id,
          code: u.units.code,
          factor: u.factor,
          isBase: u.is_base,
        }))
        .sort((a, b) => a.factor - b.factor),
    }));
  },
);

export type ProductSearchResult = Extract<
  Awaited<ReturnType<typeof searchProducts>>,
  { ok: true }
>['data'][number];
