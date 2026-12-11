'use client';
import * as React from 'react';
import { toast } from 'sonner';
import {
  PARTY_TAX_STATUSES,
  TAX_APPLIES_TO,
  TAX_CATEGORIES,
  TAX_CATEGORY_LABELS,
  type TaxKind,
  type TaxRuleInput,
  type TaxTypeInput,
} from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { FormField } from '@/components/shared/form-field';
import { useOrg } from '@/components/shared/org-context';
import { SubmitButton } from '@/components/shared/submit-button';
import { ProductPicker } from '@/features/products/components/product-picker';
import type { ProductSearchResult } from '@/features/products/actions';
import { changeTaxRate, saveTaxRule, saveTaxType } from '../actions';
import type { TaxRuleRow, TaxTypeRow } from '../queries';

export interface RuleLookups {
  units: { id: string; code: string; name: string }[];
  hsCodes: { id: string; code: string; description: string }[];
}

const s = (v: number | string | null | undefined) =>
  v === null || v === undefined ? '' : String(v);
const today = () => new Date().toISOString().slice(0, 10);
export const APPLIES_LABELS = {
  sales: 'Sales only',
  purchases: 'Purchases only',
  both: 'Sales & purchases',
} as const;
export const BUYER_LABELS = {
  registered: 'Registered buyers',
  unregistered: 'Unregistered buyers',
} as const;

/** Small controlled-form helper with server field errors. */
function useServerForm() {
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const run = (
    fn: () => Promise<{
      ok: boolean;
      error?: { message: string; fieldErrors?: Record<string, string[]> };
    }>,
    onDone: () => void,
  ) => {
    setErrors({});
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setErrors(res.error?.fieldErrors ?? {});
        if (!res.error?.fieldErrors) setError(res.error?.message ?? 'Failed');
        return;
      }
      toast.success('Saved');
      onDone();
    });
  };
  return { errors, error, pending, run, err: (k: string) => errors[k]?.[0] };
}

export function TaxTypeForm({ row, onDone }: { row: TaxTypeRow | null; onDone: () => void }) {
  const { org } = useOrg();
  const f = useServerForm();
  const [v, setV] = React.useState<TaxTypeInput>({
    organizationId: org.id,
    code: row?.code ?? '',
    name: row?.name ?? '',
    kind: row?.kind ?? 'percentage',
    treatment: row?.treatment ?? 'added',
    appliesTo: row?.applies_to ?? 'both',
    sortOrder: row?.sort_order ?? 100,
    isActive: row?.is_active ?? true,
    inBase: row?.in_base ?? false,
    onGross: row?.on_gross ?? false,
    description: row?.description ?? '',
  });
  const set = <K extends keyof TaxTypeInput>(k: K, val: TaxTypeInput[K]) => {
    setV((x) => ({ ...x, [k]: val }));
  };
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        f.run(() => saveTaxType({ ...v, ...(row && { id: row.id }) }), onDone);
      }}
    >
      {f.error && <Alert variant="destructive">{f.error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="tt-code" label="Code" required error={f.err('code')}>
          <Input
            id="tt-code"
            className="uppercase"
            value={v.code}
            onChange={(e) => {
              set('code', e.target.value);
            }}
            placeholder="ET"
          />
        </FormField>
        <FormField
          id="tt-name"
          label="Name"
          required
          className="sm:col-span-2"
          error={f.err('name')}
        >
          <Input
            id="tt-name"
            value={v.name}
            onChange={(e) => {
              set('name', e.target.value);
            }}
            placeholder="Extra Tax"
          />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="tt-kind" label="Charged as" hint={row ? 'Fixed after creation' : undefined}>
          <NativeSelect
            id="tt-kind"
            value={v.kind}
            disabled={!!row}
            onChange={(e) => {
              set('kind', e.target.value as TaxKind);
            }}
          >
            <option value="percentage">Percentage of value</option>
            <option value="per_unit">Fixed amount per unit</option>
          </NativeSelect>
        </FormField>
        <FormField id="tt-treat" label="Treatment">
          <NativeSelect
            id="tt-treat"
            value={v.treatment}
            onChange={(e) => {
              set('treatment', e.target.value as 'added');
            }}
          >
            <option value="added">Added to the invoice</option>
            <option value="withheld">Withheld (shown, not added)</option>
          </NativeSelect>
        </FormField>
        <FormField id="tt-applies" label="Applies to">
          <NativeSelect
            id="tt-applies"
            value={v.appliesTo}
            onChange={(e) => {
              set('appliesTo', e.target.value as 'both');
            }}
          >
            {TAX_APPLIES_TO.map((a) => (
              <option key={a} value={a}>
                {APPLIES_LABELS[a]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="tt-order" label="Order on invoices" error={f.err('sortOrder')}>
          <Input
            id="tt-order"
            inputMode="numeric"
            value={
              typeof v.sortOrder === 'number' || typeof v.sortOrder === 'string'
                ? String(v.sortOrder)
                : ''
            }
            onChange={(e) => {
              set('sortOrder', e.target.value as unknown as number);
            }}
          />
        </FormField>
        <FormField
          id="tt-desc"
          label="Description"
          className="sm:col-span-2"
          error={f.err('description')}
        >
          <Input
            id="tt-desc"
            value={v.description ?? ''}
            onChange={(e) => {
              set('description', e.target.value);
            }}
          />
        </FormField>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={v.isActive}
          onChange={(e) => {
            set('isActive', e.target.checked);
          }}
        />
        Active (inactive types are ignored on new documents)
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-primary"
          checked={v.inBase ?? false}
          disabled={v.treatment !== 'added'}
          onChange={(e) => {
            set('inBase', e.target.checked);
            // it must come before sales tax (order 10) to be in its base
            if (e.target.checked && Number(v.sortOrder ?? 100) >= 10) set('sortOrder', 5);
          }}
        />
        <span>
          Charge the taxes after it on value + this tax
          <span className="block text-xs text-muted-foreground">
            For FED: sales tax and further tax are worked out on the value including FED. Give this
            tax a lower &ldquo;Order on invoices&rdquo; than sales tax (e.g. 5; sales tax is 10).
          </span>
          {f.err('inBase') && (
            <span className="block text-xs text-destructive">{f.err('inBase')}</span>
          )}
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-primary"
          checked={v.onGross ?? false}
          disabled={v.kind !== 'percentage'}
          onChange={(e) => {
            set('onGross', e.target.checked);
            // it must come after sales tax (order 10) to include it
            if (e.target.checked && Number(v.sortOrder ?? 100) <= 10) set('sortOrder', 20);
          }}
        />
        <span>
          Charge this tax on the value including the taxes before it
          <span className="block text-xs text-muted-foreground">
            For advance income tax (WHT) a supplier collects, e.g. 0.5% of the value including sales
            tax: enter the rate as 0.5. Give this tax a higher &ldquo;Order on invoices&rdquo; than
            sales tax (e.g. 20; sales tax is 10).
          </span>
          {f.err('onGross') && (
            <span className="block text-xs text-destructive">{f.err('onGross')}</span>
          )}
        </span>
      </label>
      <DialogFooter>
        <SubmitButton pending={f.pending}>Save</SubmitButton>
      </DialogFooter>
    </form>
  );
}

export function TaxRuleForm({
  type,
  row,
  lookups,
  onDone,
}: {
  type: TaxTypeRow;
  row: TaxRuleRow | null;
  lookups: RuleLookups;
  onDone: () => void;
}) {
  const { org } = useOrg();
  const f = useServerForm();
  const [product, setProduct] = React.useState<ProductSearchResult | null>(
    row?.product_id && row.products
      ? {
          id: row.product_id,
          sku: row.products.sku,
          name: row.products.name,
          saleRate: 0,
          purchaseRate: 0,
          units: [],
        }
      : null,
  );
  const [v, setV] = React.useState<TaxRuleInput>({
    organizationId: org.id,
    taxTypeId: type.id,
    kind: type.kind,
    isExempt: row?.is_exempt ?? false,
    rate: s(row?.rate),
    amountPerUnit: s(row?.amount_per_unit),
    unitId: row?.unit_id ?? lookups.units.find((u) => u.code === 'L')?.id ?? '',
    hsCodeId: row?.hs_code_id ?? '',
    taxCategory: row?.tax_category ?? '',
    buyerStatus: row?.buyer_status ?? '',
    effectiveFrom: row?.effective_from ?? today(),
    effectiveTo: row?.effective_to ?? '',
    notes: row?.notes ?? '',
  });
  const set = <K extends keyof TaxRuleInput>(k: K, val: TaxRuleInput[K]) => {
    setV((x) => ({ ...x, [k]: val }));
  };

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        f.run(
          () => saveTaxRule({ ...v, productId: product?.id ?? '', ...(row && { id: row.id }) }),
          onDone,
        );
      }}
    >
      {f.error && <Alert variant="destructive">{f.error}</Alert>}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={v.isExempt}
          onChange={(e) => {
            set('isExempt', e.target.checked);
          }}
        />
        Exempt (this tax does not apply in this scope)
      </label>
      {!v.isExempt &&
        (type.kind === 'percentage' ? (
          <FormField id="tr-rate" label="Rate %" required error={f.err('rate')}>
            <Input
              id="tr-rate"
              inputMode="decimal"
              autoFocus
              value={v.rate ?? ''}
              onChange={(e) => {
                set('rate', e.target.value);
              }}
            />
          </FormField>
        ) : (
          <div className="grid grid-cols-[1fr_10rem] gap-3">
            <FormField id="tr-amount" label="Amount" required error={f.err('amountPerUnit')}>
              <Input
                id="tr-amount"
                inputMode="decimal"
                autoFocus
                value={v.amountPerUnit ?? ''}
                onChange={(e) => {
                  set('amountPerUnit', e.target.value);
                }}
              />
            </FormField>
            <FormField id="tr-unit" label="Per" required error={f.err('unitId')}>
              <NativeSelect
                id="tr-unit"
                value={v.unitId ?? ''}
                onChange={(e) => {
                  set('unitId', e.target.value);
                }}
              >
                {lookups.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
        ))}
      <fieldset className="grid gap-3 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">Applies to (leave blank for all)</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="tr-cat" label="Tax category">
            <NativeSelect
              id="tr-cat"
              value={v.taxCategory ?? ''}
              onChange={(e) => {
                set('taxCategory', e.target.value as '');
              }}
            >
              <option value="">Any category</option>
              {TAX_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {TAX_CATEGORY_LABELS[c]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="tr-buyer" label="Buyer">
            <NativeSelect
              id="tr-buyer"
              value={v.buyerStatus ?? ''}
              onChange={(e) => {
                set('buyerStatus', e.target.value as '');
              }}
            >
              <option value="">Any buyer</option>
              {PARTY_TAX_STATUSES.map((b) => (
                <option key={b} value={b}>
                  {BUYER_LABELS[b]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="tr-hs" label="HS code">
            <NativeSelect
              id="tr-hs"
              value={v.hsCodeId ?? ''}
              onChange={(e) => {
                set('hsCodeId', e.target.value);
              }}
            >
              <option value="">Any HS code</option>
              {lookups.hsCodes.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.code} — {h.description}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="tr-product" label="Product">
            <ProductPicker id="tr-product" value={product} onChange={setProduct} />
          </FormField>
        </div>
        <p className="text-xs text-muted-foreground">
          The most specific matching rule wins: product, then HS code, then category, then default.
        </p>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="tr-from" label="Effective from" required error={f.err('effectiveFrom')}>
          <Input
            id="tr-from"
            type="date"
            value={v.effectiveFrom}
            onChange={(e) => {
              set('effectiveFrom', e.target.value);
            }}
          />
        </FormField>
        <FormField
          id="tr-to"
          label="Effective to"
          hint="Leave empty while in force"
          error={f.err('effectiveTo')}
        >
          <Input
            id="tr-to"
            type="date"
            value={v.effectiveTo ?? ''}
            onChange={(e) => {
              set('effectiveTo', e.target.value);
            }}
          />
        </FormField>
      </div>
      <FormField
        id="tr-notes"
        label="Notes"
        hint="e.g. SRO / notification reference"
        error={f.err('notes')}
      >
        <Input
          id="tr-notes"
          value={v.notes ?? ''}
          onChange={(e) => {
            set('notes', e.target.value);
          }}
        />
      </FormField>
      <DialogFooter>
        <SubmitButton pending={f.pending}>Save rule</SubmitButton>
      </DialogFooter>
    </form>
  );
}

/** Rate change from a date (keeps history; atomic in the database). */
export function ChangeRateForm({
  type,
  row,
  onDone,
}: {
  type: TaxTypeRow;
  row: TaxRuleRow;
  onDone: () => void;
}) {
  const { org } = useOrg();
  const f = useServerForm();
  const [from, setFrom] = React.useState(today());
  const [value, setValue] = React.useState('');
  const [exempt, setExempt] = React.useState(false);
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        f.run(
          () =>
            changeTaxRate({
              organizationId: org.id,
              ruleId: row.id,
              from,
              isExempt: exempt,
              ...(type.kind === 'percentage' ? { rate: value } : { amountPerUnit: value }),
            }),
          onDone,
        );
      }}
    >
      {f.error && <Alert variant="destructive">{f.error}</Alert>}
      <p className="text-sm text-muted-foreground">
        The current rule ends the day before; invoices dated earlier keep the old rate.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="cr-from" label="New rate starts on" required error={f.err('from')}>
          <Input
            id="cr-from"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
            }}
          />
        </FormField>
        <FormField
          id="cr-value"
          label={
            type.kind === 'percentage'
              ? 'New rate %'
              : `New amount per ${row.units?.code ?? 'unit'}`
          }
          required={!exempt}
          error={f.err('rate') ?? f.err('amountPerUnit')}
        >
          <Input
            id="cr-value"
            inputMode="decimal"
            autoFocus
            disabled={exempt}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
            }}
          />
        </FormField>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={exempt}
          onChange={(e) => {
            setExempt(e.target.checked);
          }}
        />
        Becomes exempt from this date
      </label>
      <DialogFooter>
        <SubmitButton pending={f.pending}>Apply new rate</SubmitButton>
      </DialogFooter>
    </form>
  );
}
