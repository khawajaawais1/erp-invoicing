'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, PackagePlus, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { dec, formatQty, suggestedUnitCost, toBaseQty } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { FormField } from '@/components/shared/form-field';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { SubmitButton } from '@/components/shared/submit-button';
import { ProductPicker } from '@/features/products/components/product-picker';
import type { ProductSearchResult } from '@/features/products/actions';
import { adjustStock, recordOpeningStock, transferStock } from '../actions';

export interface WarehouseOption {
  id: string;
  code: string;
  name: string;
  is_default: boolean;
}

type Mode = 'opening' | 'adjust' | 'transfer';
const today = () => new Date().toISOString().slice(0, 10);

const META: Record<
  Mode,
  { title: string; description: string; icon: React.ReactNode; button: string }
> = {
  opening: {
    title: 'Opening stock',
    description: 'Stock you already hold, with what it cost you.',
    icon: <PackagePlus />,
    button: 'Opening stock',
  },
  adjust: {
    title: 'Adjust stock',
    description: 'Correct a count, record damage or samples. Use a minus sign to reduce.',
    icon: <SlidersHorizontal />,
    button: 'Adjust',
  },
  transfer: {
    title: 'Transfer stock',
    description: 'Move stock between warehouses. Cost is unchanged.',
    icon: <ArrowLeftRight />,
    button: 'Transfer',
  },
};

/**
 * One dialog for opening stock, adjustments and transfers. Quantities can be
 * entered in any of the product's units; the base-unit result is previewed.
 */
export function StockDialog({
  mode,
  warehouses,
  product: presetProduct,
  trigger,
}: {
  mode: Mode;
  warehouses: WarehouseOption[];
  product?: ProductSearchResult | null;
  trigger?: React.ReactNode;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const router = useRouter();
  const meta = META[mode];
  const defaultWh = warehouses.find((w) => w.is_default)?.id ?? warehouses[0]?.id ?? '';

  const [open, setOpen] = React.useState(false);
  const [product, setProduct] = React.useState<ProductSearchResult | null>(presetProduct ?? null);
  const [unitId, setUnitId] = React.useState('');
  const [warehouseId, setWarehouseId] = React.useState(defaultWh);
  const [toWarehouseId, setToWarehouseId] = React.useState('');
  const [qty, setQty] = React.useState('');
  const [cost, setCost] = React.useState('');
  // Opening stock: suggest the product's purchase rate until the user types a cost.
  const [costTouched, setCostTouched] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [date, setDate] = React.useState(today());
  const [error, setError] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [pending, startTransition] = React.useTransition();

  React.useEffect(() => {
    if (!product) return;
    // Default to the largest packaging unit for opening stock (drums), base unit otherwise.
    const units = product.units;
    setUnitId(
      (mode === 'opening' ? units[units.length - 1] : units.find((u) => u.isBase))?.unitId ??
        units[0]?.unitId ??
        '',
    );
  }, [product, mode]);

  React.useEffect(() => {
    if (mode !== 'opening' || costTouched) return;
    const u = product?.units.find((x) => x.unitId === unitId);
    setCost(product && u ? suggestedUnitCost(product.purchaseRate, u.factor) : '');
  }, [product, unitId, mode, costTouched]);

  const reset = () => {
    setProduct(presetProduct ?? null);
    setQty('');
    setCost('');
    setCostTouched(false);
    setReason('');
    setDate(today());
    setError(null);
    setErrors({});
    setWarehouseId(defaultWh);
    setToWarehouseId('');
  };

  const unit = product?.units.find((u) => u.unitId === unitId);
  const base = product?.units.find((u) => u.isBase);
  let preview: string | null = null;
  try {
    if (unit && base && qty && !unit.isBase)
      preview = `= ${formatQty(toBaseQty(qty, unit.factor), org.locale, base.code)}`;
    if (
      unit &&
      base &&
      cost &&
      qty &&
      mode !== 'transfer' &&
      !unit.isBase &&
      dec(unit.factor).gt(0)
    ) {
      preview = `${preview ?? ''} · ${fmt.money(dec(cost).div(unit.factor))} per ${base.code}`;
    }
  } catch {
    preview = null;
  }

  const submit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setErrors({});
    if (!product) {
      setErrors({ productId: ['Choose a product'] });
      return;
    }
    startTransition(async () => {
      const common = {
        organizationId: org.id,
        productId: product.id,
        unitId,
        qty: qty.trim(),
        date,
      };
      const res =
        mode === 'opening'
          ? await recordOpeningStock({ ...common, warehouseId, unitCost: cost.trim() })
          : mode === 'adjust'
            ? await adjustStock({ ...common, warehouseId, reason, unitCost: cost.trim() })
            : await transferStock({
                ...common,
                fromWarehouseId: warehouseId,
                toWarehouseId,
                reason,
              });
      if (!res.ok) {
        setErrors(res.error.fieldErrors ?? {});
        if (!res.error.fieldErrors) setError(res.error.message);
        return;
      }
      toast.success(`${meta.title} saved`);
      setOpen(false);
      reset();
      router.refresh();
    });
  };

  const err = (k: string) => errors[k]?.[0];

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant={mode === 'opening' ? 'default' : 'outline'} size="sm">
            {meta.icon} {meta.button}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{meta.title}</DialogTitle>
          <DialogDescription>{meta.description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          {error && <Alert variant="destructive">{error}</Alert>}
          {!presetProduct && (
            <FormField id="sd-product" label="Product" required error={err('productId')}>
              <ProductPicker
                id="sd-product"
                value={product}
                onChange={setProduct}
                trackedOnly
                invalid={!!err('productId')}
              />
            </FormField>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="sd-wh"
              label={mode === 'transfer' ? 'From warehouse' : 'Warehouse'}
              required
              error={err('warehouseId') ?? err('fromWarehouseId')}
            >
              <NativeSelect
                id="sd-wh"
                value={warehouseId}
                onChange={(e) => {
                  setWarehouseId(e.target.value);
                }}
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            {mode === 'transfer' ? (
              <FormField id="sd-to" label="To warehouse" required error={err('toWarehouseId')}>
                <NativeSelect
                  id="sd-to"
                  value={toWarehouseId}
                  onChange={(e) => {
                    setToWarehouseId(e.target.value);
                  }}
                >
                  <option value="">Choose…</option>
                  {warehouses
                    .filter((w) => w.id !== warehouseId)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                </NativeSelect>
              </FormField>
            ) : (
              <FormField id="sd-date" label="Date" required error={err('date')}>
                <Input
                  id="sd-date"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                  }}
                />
              </FormField>
            )}
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <FormField
              id="sd-qty"
              label="Quantity"
              required
              error={err('qty')}
              hint={preview ?? undefined}
            >
              <Input
                id="sd-qty"
                inputMode="decimal"
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value);
                }}
                placeholder={mode === 'adjust' ? 'e.g. -20' : 'e.g. 5'}
              />
            </FormField>
            <FormField id="sd-unit" label="Unit" error={err('unitId')}>
              <NativeSelect
                id="sd-unit"
                className="w-28"
                value={unitId}
                onChange={(e) => {
                  setUnitId(e.target.value);
                }}
                disabled={!product}
              >
                {product?.units.map((u) => (
                  <option key={u.unitId} value={u.unitId}>
                    {u.code}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          {mode !== 'transfer' && (
            <FormField
              id="sd-cost"
              label={`Cost per ${unit?.code ?? 'unit'}`}
              required={mode === 'opening'}
              hint={
                mode === 'adjust'
                  ? 'Only for increases. Leave empty to use the current average cost.'
                  : 'What you paid, excluding sales tax. Filled in from the product’s purchase rate; change it if the actual cost was different.'
              }
              error={err('unitCost')}
            >
              <Input
                id="sd-cost"
                inputMode="decimal"
                value={cost}
                onChange={(e) => {
                  setCost(e.target.value);
                  setCostTouched(true);
                }}
              />
            </FormField>
          )}
          {mode !== 'opening' && (
            <FormField
              id="sd-reason"
              label="Reason"
              required={mode === 'adjust'}
              error={err('reason')}
            >
              <Input
                id="sd-reason"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                }}
                placeholder={mode === 'adjust' ? 'e.g. Physical count, leakage' : 'Optional'}
              />
            </FormField>
          )}
          {mode === 'transfer' && (
            <FormField id="sd-tdate" label="Date" error={err('date')}>
              <Input
                id="sd-tdate"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                }}
              />
            </FormField>
          )}
          <DialogFooter>
            <SubmitButton pending={pending}>Save</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
