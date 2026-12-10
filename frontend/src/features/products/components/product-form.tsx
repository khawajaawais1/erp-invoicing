'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { productSchema, TAX_CATEGORIES, TAX_CATEGORY_LABELS, type ProductInput } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { FormField, fieldAria } from '@/components/shared/form-field';
import { useCan, useOrg } from '@/components/shared/org-context';
import { SubmitButton } from '@/components/shared/submit-button';
import { applyServerErrors } from '@/lib/forms';
import { createProduct, updateProduct } from '../actions';

export interface ProductFormLookups {
  units: { id: string; code: string; name: string; dimension: string }[];
  categories: { id: string; name: string }[];
  brands: { id: string; name: string }[];
  hsCodes: { id: string; code: string; description: string; default_tax_category: string }[];
}

type Values = Omit<ProductInput, 'organizationId'>;

export function ProductForm({
  productId,
  defaults,
  lookups,
  baseUnitLocked,
}: {
  productId?: string;
  defaults?: Partial<Values>;
  lookups: ProductFormLookups;
  /** Base unit can't change once stock exists. */
  baseUnitLocked?: boolean;
}) {
  const { org } = useOrg();
  const router = useRouter();
  const canEdit = useCan('products.write');
  const [formError, setFormError] = React.useState<string | null>(null);
  const form = useForm<ProductInput>({
    resolver: zodResolver(productSchema) as unknown as Resolver<ProductInput>,
    defaultValues: {
      organizationId: org.id,
      sku: '',
      name: '',
      description: '',
      barcode: '',
      categoryId: '',
      brandId: '',
      hsCodeId: '',
      baseUnitId: lookups.units.find((u) => u.code === 'pcs')?.id ?? '',
      taxCategory: 'standard',
      saleRate: '0',
      purchaseRate: '0',
      retailPrice: '',
      reorderLevel: '0',
      trackInventory: true,
      ...defaults,
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const e = (k: keyof ProductInput) => errors[k]?.message;

  // Picking an HS code suggests its default tax category.
  const hsId = form.watch('hsCodeId');
  React.useEffect(() => {
    const hs = lookups.hsCodes.find((h) => h.id === hsId);
    if (hs && !productId) form.setValue('taxCategory', hs.default_tax_category as 'standard');
  }, [hsId, lookups.hsCodes, form, productId]);

  const baseUnit = lookups.units.find((u) => u.id === form.watch('baseUnitId'));

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const res = productId
      ? await updateProduct({ ...values, id: productId })
      : await createProduct(values);
    if (!res.ok) {
      if (!applyServerErrors(form.setError, res.error)) setFormError(res.error.message);
      return;
    }
    toast.success(productId ? 'Product saved' : 'Product created');
    if (productId) {
      form.reset(values);
      router.refresh();
    } else {
      router.push(`/${org.slug}/products/${res.data.id}?tab=units`);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      {formError && <Alert variant="destructive">{formError}</Alert>}
      <fieldset disabled={!canEdit} className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                id="name"
                label="Name"
                required
                className="sm:col-span-2"
                error={e('name')}
              >
                <Input
                  autoFocus={!productId}
                  {...fieldAria('name', e('name'))}
                  {...form.register('name')}
                  placeholder="e.g. Toluene"
                />
              </FormField>
              <FormField id="sku" label="SKU / code" required error={e('sku')}>
                <Input
                  className="font-mono"
                  {...fieldAria('sku', e('sku'))}
                  {...form.register('sku')}
                  placeholder="TOL-001"
                />
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField id="categoryId" label="Category" error={e('categoryId')}>
                <NativeSelect id="categoryId" {...form.register('categoryId')}>
                  <option value="">— none —</option>
                  {lookups.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField id="brandId" label="Brand" error={e('brandId')}>
                <NativeSelect id="brandId" {...form.register('brandId')}>
                  <option value="">— none —</option>
                  {lookups.brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField id="barcode" label="Barcode" error={e('barcode')}>
                <Input {...fieldAria('barcode', e('barcode'))} {...form.register('barcode')} />
              </FormField>
            </div>
            <FormField id="description" label="Description" error={e('description')}>
              <Textarea
                rows={2}
                {...fieldAria('description', e('description'))}
                {...form.register('description')}
              />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Unit, pricing & tax</CardTitle>
            <CardDescription>
              Prices are per base unit{baseUnit ? ` (per ${baseUnit.code})` : ''}. Add drums, bags
              or other packaging after saving.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                id="baseUnitId"
                label="Base unit"
                required
                hint={
                  baseUnitLocked ? 'Locked: stock already recorded' : 'The unit stock is counted in'
                }
                error={e('baseUnitId')}
              >
                <NativeSelect
                  id="baseUnitId"
                  disabled={baseUnitLocked}
                  {...form.register('baseUnitId')}
                >
                  {lookups.units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.code} — {u.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField id="hsCodeId" label="HS code" error={e('hsCodeId')}>
                <NativeSelect id="hsCodeId" {...form.register('hsCodeId')}>
                  <option value="">— none —</option>
                  {lookups.hsCodes.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.code} — {h.description}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField id="taxCategory" label="Tax category" error={e('taxCategory')}>
                <NativeSelect id="taxCategory" {...form.register('taxCategory')}>
                  {TAX_CATEGORIES.map((t) => (
                    <option key={t} value={t}>
                      {TAX_CATEGORY_LABELS[t]}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-4">
              <FormField
                id="purchaseRate"
                label="Purchase rate"
                hint="Optional. Fills in purchases and opening stock"
                error={e('purchaseRate')}
              >
                <Input
                  inputMode="decimal"
                  {...fieldAria('purchaseRate', e('purchaseRate'))}
                  {...form.register('purchaseRate')}
                />
              </FormField>
              <FormField
                id="saleRate"
                label="Sale rate"
                hint="Optional. Fills in sales invoices"
                error={e('saleRate')}
              >
                <Input
                  inputMode="decimal"
                  {...fieldAria('saleRate', e('saleRate'))}
                  {...form.register('saleRate')}
                />
              </FormField>
              <FormField
                id="retailPrice"
                label="Retail price"
                hint="Optional. For your reference (MRP)"
                error={e('retailPrice')}
              >
                <Input
                  inputMode="decimal"
                  {...fieldAria('retailPrice', e('retailPrice'))}
                  {...form.register('retailPrice')}
                />
              </FormField>
              <FormField
                id="reorderLevel"
                label="Reorder level"
                hint="Low-stock alert below this"
                error={e('reorderLevel')}
              >
                <Input
                  inputMode="decimal"
                  {...fieldAria('reorderLevel', e('reorderLevel'))}
                  {...form.register('reorderLevel')}
                />
              </FormField>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                {...form.register('trackInventory')}
              />
              Track stock for this product (turn off for services)
            </label>
          </CardContent>
        </Card>
      </fieldset>
      {canEdit && (
        <div className="flex justify-end">
          <SubmitButton pending={isSubmitting} disabled={!!productId && !isDirty}>
            {productId ? 'Save changes' : 'Create product'}
          </SubmitButton>
        </div>
      )}
    </form>
  );
}
