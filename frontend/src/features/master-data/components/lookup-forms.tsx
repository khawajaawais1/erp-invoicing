'use client';
import * as React from 'react';
import { useForm, type FieldValues, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import type { z } from 'zod';
import {
  brandSchema,
  categorySchema,
  hsCodeSchema,
  TAX_CATEGORIES,
  TAX_CATEGORY_LABELS,
  UNIT_DIMENSION_LABELS,
  UNIT_DIMENSIONS,
  unitSchema,
  warehouseSchema,
  type Result,
} from '@erp/shared';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { FormField, fieldAria } from '@/components/shared/form-field';
import { useOrg } from '@/components/shared/org-context';
import { SubmitButton } from '@/components/shared/submit-button';
import { applyServerErrors } from '@/lib/forms';
import { saveBrand, saveCategory, saveHsCode, saveUnit, saveWarehouse } from '../actions';

type Action<I> = (input: I) => Promise<Result<{ ok: true }>>;

/** Shared RHF wiring for small lookup forms. */
function useLookupForm<S extends z.ZodType<FieldValues, FieldValues>>(
  schema: S,
  defaults: z.input<S>,
  action: Action<z.input<S> & { id?: string }>,
  id: string | undefined,
  onDone: () => void,
) {
  const form = useForm<z.input<S>>({
    resolver: zodResolver(schema as never) as unknown as Resolver<z.input<S>>,
    defaultValues: defaults as never,
  });
  const onSubmit = form.handleSubmit(async (values) => {
    const res = await action({ ...(values as object), ...(id ? { id } : {}) } as z.input<S> & {
      id?: string;
    });
    if (!res.ok) {
      if (!applyServerErrors(form.setError, res.error)) toast.error(res.error.message);
      return;
    }
    toast.success('Saved');
    onDone();
  });
  return {
    form,
    onSubmit,
    errors: form.formState.errors as Record<string, { message?: string } | undefined>,
    pending: form.formState.isSubmitting,
  };
}

function Footer({ pending }: { pending: boolean }) {
  return (
    <DialogFooter>
      <SubmitButton pending={pending}>Save</SubmitButton>
    </DialogFooter>
  );
}

export function UnitForm({
  row,
  onDone,
}: {
  row: { id: string; code: string; name: string; dimension: string; factor: number } | null;
  onDone: () => void;
}) {
  const { org } = useOrg();
  const { form, onSubmit, errors, pending } = useLookupForm(
    unitSchema,
    {
      organizationId: org.id,
      code: row?.code ?? '',
      name: row?.name ?? '',
      dimension: (row?.dimension ?? 'count') as 'count',
      factor: row ? String(row.factor) : '1',
    },
    saveUnit,
    row?.id,
    onDone,
  );
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="u-code" label="Code" required error={errors.code?.message}>
          <Input
            {...fieldAria('u-code', errors.code?.message)}
            {...form.register('code')}
            placeholder="e.g. can20"
          />
        </FormField>
        <FormField id="u-name" label="Name" required error={errors.name?.message}>
          <Input
            {...fieldAria('u-name', errors.name?.message)}
            {...form.register('name')}
            placeholder="20 L jerry can"
          />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="u-dim" label="Measures" error={errors.dimension?.message}>
          <NativeSelect id="u-dim" {...form.register('dimension')}>
            {UNIT_DIMENSIONS.map((d) => (
              <option key={d} value={d}>
                {UNIT_DIMENSION_LABELS[d]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          id="u-factor"
          label="Size in reference unit"
          hint="kg, L, pcs or m. Packaging: 1 (set the size per product)."
          error={errors.factor?.message}
        >
          <Input
            inputMode="decimal"
            {...fieldAria('u-factor', errors.factor?.message)}
            {...form.register('factor')}
          />
        </FormField>
      </div>
      <Footer pending={pending} />
    </form>
  );
}

export function CategoryForm({
  row,
  onDone,
  categories,
}: {
  row: { id: string; name: string; code: string | null; parent_id: string | null } | null;
  onDone: () => void;
  categories: { id: string; name: string }[];
}) {
  const { org } = useOrg();
  const { form, onSubmit, errors, pending } = useLookupForm(
    categorySchema,
    {
      organizationId: org.id,
      name: row?.name ?? '',
      code: row?.code ?? '',
      parentId: row?.parent_id ?? '',
    },
    saveCategory,
    row?.id,
    onDone,
  );
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField id="c-name" label="Name" required error={errors.name?.message}>
        <Input
          autoFocus
          {...fieldAria('c-name', errors.name?.message)}
          {...form.register('name')}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="c-code" label="Code" error={errors.code?.message}>
          <Input {...fieldAria('c-code', errors.code?.message)} {...form.register('code')} />
        </FormField>
        <FormField id="c-parent" label="Parent category" error={errors.parentId?.message}>
          <NativeSelect id="c-parent" {...form.register('parentId')}>
            <option value="">— none —</option>
            {categories
              .filter((c) => c.id !== row?.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </NativeSelect>
        </FormField>
      </div>
      <Footer pending={pending} />
    </form>
  );
}

export function BrandForm({
  row,
  onDone,
}: {
  row: { id: string; name: string } | null;
  onDone: () => void;
}) {
  const { org } = useOrg();
  const { form, onSubmit, errors, pending } = useLookupForm(
    brandSchema,
    { organizationId: org.id, name: row?.name ?? '' },
    saveBrand,
    row?.id,
    onDone,
  );
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField id="b-name" label="Name" required error={errors.name?.message}>
        <Input
          autoFocus
          {...fieldAria('b-name', errors.name?.message)}
          {...form.register('name')}
        />
      </FormField>
      <Footer pending={pending} />
    </form>
  );
}

export function HsCodeForm({
  row,
  onDone,
}: {
  row: {
    id: string;
    code: string;
    description: string;
    default_tax_rate: number | null;
    default_tax_category: string;
    uom_code: string | null;
  } | null;
  onDone: () => void;
}) {
  const { org } = useOrg();
  const { form, onSubmit, errors, pending } = useLookupForm(
    hsCodeSchema,
    {
      organizationId: org.id,
      code: row?.code ?? '',
      description: row?.description ?? '',
      defaultTaxRate:
        row?.default_tax_rate === null || row?.default_tax_rate === undefined
          ? ''
          : String(row.default_tax_rate),
      defaultTaxCategory: (row?.default_tax_category ?? 'standard') as 'standard',
      uomCode: row?.uom_code ?? '',
    },
    saveHsCode,
    row?.id,
    onDone,
  );
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="h-code"
          label="HS code"
          required
          hint="e.g. 2902.3000"
          error={errors.code?.message}
        >
          <Input
            autoFocus
            {...fieldAria('h-code', errors.code?.message)}
            {...form.register('code')}
          />
        </FormField>
        <FormField
          id="h-uom"
          label="FBR unit of measure"
          hint="e.g. Liter, KG"
          error={errors.uomCode?.message}
        >
          <Input {...fieldAria('h-uom', errors.uomCode?.message)} {...form.register('uomCode')} />
        </FormField>
      </div>
      <FormField id="h-desc" label="Description" required error={errors.description?.message}>
        <Input
          {...fieldAria('h-desc', errors.description?.message)}
          {...form.register('description')}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="h-cat"
          label="Default tax category"
          error={errors.defaultTaxCategory?.message}
        >
          <NativeSelect id="h-cat" {...form.register('defaultTaxCategory')}>
            {TAX_CATEGORIES.map((t) => (
              <option key={t} value={t}>
                {TAX_CATEGORY_LABELS[t]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="h-rate" label="Default tax rate %" error={errors.defaultTaxRate?.message}>
          <Input
            inputMode="decimal"
            {...fieldAria('h-rate', errors.defaultTaxRate?.message)}
            {...form.register('defaultTaxRate')}
          />
        </FormField>
      </div>
      <Footer pending={pending} />
    </form>
  );
}

export function WarehouseForm({
  row,
  onDone,
}: {
  row: {
    id: string;
    code: string;
    name: string;
    address: string | null;
    is_default: boolean;
  } | null;
  onDone: () => void;
}) {
  const { org } = useOrg();
  const { form, onSubmit, errors, pending } = useLookupForm(
    warehouseSchema,
    {
      organizationId: org.id,
      code: row?.code ?? '',
      name: row?.name ?? '',
      address: row?.address ?? '',
      isDefault: row?.is_default ?? false,
    },
    saveWarehouse,
    row?.id,
    onDone,
  );
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="w-code" label="Code" required error={errors.code?.message}>
          <Input
            autoFocus
            className="uppercase"
            {...fieldAria('w-code', errors.code?.message)}
            {...form.register('code')}
          />
        </FormField>
        <FormField
          id="w-name"
          label="Name"
          required
          className="sm:col-span-2"
          error={errors.name?.message}
        >
          <Input {...fieldAria('w-name', errors.name?.message)} {...form.register('name')} />
        </FormField>
      </div>
      <FormField id="w-addr" label="Address" error={errors.address?.message}>
        <Input {...fieldAria('w-addr', errors.address?.message)} {...form.register('address')} />
      </FormField>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-primary" {...form.register('isDefault')} />{' '}
        Default warehouse
      </label>
      <Footer pending={pending} />
    </form>
  );
}
