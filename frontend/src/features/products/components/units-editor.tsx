'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { dec, packPrice } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FormField } from '@/components/shared/form-field';
import { useCan, useOrg, useOrgFormat } from '@/components/shared/org-context';
import { SubmitButton } from '@/components/shared/submit-button';
import { deleteProductUnit, saveProductUnit } from '../actions';

export interface PackRow {
  id: string;
  unit_id: string;
  factor: number;
  is_base: boolean;
  is_default_sale: boolean;
  is_default_purchase: boolean;
  barcode: string | null;
  weight_kg: number | null;
  volume_l: number | null;
  sale_rate: number | null;
  purchase_rate: number | null;
  units: { code: string; name: string };
}

const str = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));

/** Packaging units: base + alternates with conversion factors (1 drum = 200 L). */
export function UnitsEditor({
  productId,
  rows,
  baseCode,
  saleRate,
  purchaseRate,
  units,
}: {
  productId: string;
  rows: PackRow[];
  baseCode: string;
  saleRate: number;
  purchaseRate: number;
  units: { id: string; code: string; name: string }[];
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const router = useRouter();
  const canEdit = useCan('products.write');
  const [editing, setEditing] = React.useState<PackRow | 'new' | null>(null);
  const [pending, startTransition] = React.useTransition();

  const remove = (r: PackRow) => {
    if (!window.confirm(`Remove ${r.units.code} from this product?`)) return;
    startTransition(async () => {
      const res = await deleteProductUnit({ organizationId: org.id, id: r.id });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success('Unit removed');
      router.refresh();
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1.5">
          <CardTitle>Units & packaging</CardTitle>
          <CardDescription>
            Sell and buy in any of these units. Stock is always counted in {baseCode}.
          </CardDescription>
        </div>
        {canEdit && (
          <Button
            size="sm"
            onClick={() => {
              setEditing('new');
            }}
          >
            <Plus /> Add unit
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Unit</TableHead>
              <TableHead className="text-right">Contains</TableHead>
              <TableHead className="text-right">Sale price</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Purchase price</TableHead>
              <TableHead className="hidden md:table-cell">Defaults</TableHead>
              <TableHead className="w-24">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <span className="font-medium">{r.units.code}</span>{' '}
                  <span className="text-muted-foreground">{r.units.name}</span>
                  {r.is_base && (
                    <Badge variant="secondary" className="ml-2">
                      Base
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.is_base ? '—' : fmt.qty(r.factor, baseCode)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {fmt.amount(packPrice(saleRate, r.factor, r.sale_rate).toFixed(4))}
                  {r.sale_rate !== null && (
                    <span className="ml-1 text-xs text-muted-foreground">(set)</span>
                  )}
                </TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">
                  {fmt.amount(packPrice(purchaseRate, r.factor, r.purchase_rate).toFixed(4))}
                </TableCell>
                <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                  {[r.is_default_sale && 'sale', r.is_default_purchase && 'purchase']
                    .filter(Boolean)
                    .join(', ') || '—'}
                </TableCell>
                <TableCell className="text-right">
                  {canEdit && !r.is_base && (
                    <div className="flex justify-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${r.units.code}`}
                        onClick={() => {
                          setEditing(r);
                        }}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${r.units.code}`}
                        disabled={pending}
                        onClick={() => {
                          remove(r);
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
      <Dialog
        open={editing !== null}
        onOpenChange={(o) => {
          if (!o) setEditing(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Add unit' : 'Edit unit'}</DialogTitle>
            <DialogDescription>How many {baseCode} does one of this unit hold?</DialogDescription>
          </DialogHeader>
          {editing !== null && (
            <PackForm
              productId={productId}
              row={editing === 'new' ? null : editing}
              baseCode={baseCode}
              saleRate={saleRate}
              units={units.filter(
                (u) => editing !== 'new' || !rows.some((r) => r.unit_id === u.id),
              )}
              onDone={() => {
                setEditing(null);
                router.refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function PackForm({
  productId,
  row,
  baseCode,
  saleRate,
  units,
  onDone,
}: {
  productId: string;
  row: PackRow | null;
  baseCode: string;
  saleRate: number;
  units: { id: string; code: string; name: string }[];
  onDone: () => void;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const [v, setV] = React.useState({
    unitId: row?.unit_id ?? units.find((u) => u.code === 'drum')?.id ?? units[0]?.id ?? '',
    factor: str(row?.factor),
    saleRate: str(row?.sale_rate),
    purchaseRate: str(row?.purchase_rate),
    barcode: row?.barcode ?? '',
    weightKg: str(row?.weight_kg),
    volumeL: str(row?.volume_l),
    isDefaultSale: row?.is_default_sale ?? false,
    isDefaultPurchase: row?.is_default_purchase ?? false,
  });
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const set =
    (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setV((s) => ({
        ...s,
        [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
      }));
    };
  const code = units.find((u) => u.id === v.unitId)?.code ?? row?.units.code ?? 'unit';
  let derived: string | null = null;
  try {
    if (v.factor) derived = fmt.amount(dec(saleRate).times(v.factor).toFixed(4));
  } catch {
    derived = null;
  }

  const submit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveProductUnit({
        organizationId: org.id,
        productId,
        ...(row ? { id: row.id } : {}),
        ...v,
      });
      if (!res.ok) {
        setErrors(res.error.fieldErrors ?? {});
        if (!res.error.fieldErrors) setError(res.error.message);
        return;
      }
      toast.success('Unit saved');
      onDone();
    });
  };
  const err = (k: string) => errors[k]?.[0];

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="pu-unit" label="Unit" required error={err('unitId')}>
          <NativeSelect id="pu-unit" value={v.unitId} onChange={set('unitId')} disabled={!!row}>
            {row && (
              <option value={row.unit_id}>
                {row.units.code} — {row.units.name}
              </option>
            )}
            {!row &&
              units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name}
                </option>
              ))}
          </NativeSelect>
        </FormField>
        <FormField
          id="pu-factor"
          label={`${baseCode} per ${code}`}
          required
          error={err('factor')}
          hint={v.factor ? `1 ${code} = ${v.factor} ${baseCode}` : undefined}
        >
          <Input
            id="pu-factor"
            inputMode="decimal"
            autoFocus
            value={v.factor}
            onChange={set('factor')}
            placeholder="200"
          />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="pu-sale"
          label={`Sale price per ${code}`}
          hint={
            derived
              ? `Leave empty to use ${derived} (from the base price)`
              : 'Leave empty to derive from the base price'
          }
          error={err('saleRate')}
        >
          <Input id="pu-sale" inputMode="decimal" value={v.saleRate} onChange={set('saleRate')} />
        </FormField>
        <FormField
          id="pu-purchase"
          label={`Purchase price per ${code}`}
          error={err('purchaseRate')}
        >
          <Input
            id="pu-purchase"
            inputMode="decimal"
            value={v.purchaseRate}
            onChange={set('purchaseRate')}
          />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="pu-weight" label="Gross weight (kg)" error={err('weightKg')}>
          <Input id="pu-weight" inputMode="decimal" value={v.weightKg} onChange={set('weightKg')} />
        </FormField>
        <FormField id="pu-volume" label="Volume (L)" error={err('volumeL')}>
          <Input id="pu-volume" inputMode="decimal" value={v.volumeL} onChange={set('volumeL')} />
        </FormField>
        <FormField id="pu-barcode" label="Barcode" error={err('barcode')}>
          <Input id="pu-barcode" value={v.barcode} onChange={set('barcode')} />
        </FormField>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={v.isDefaultSale}
            onChange={set('isDefaultSale')}
          />{' '}
          Default for sales
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={v.isDefaultPurchase}
            onChange={set('isDefaultPurchase')}
          />{' '}
          Default for purchases
        </label>
      </div>
      <DialogFooter>
        <SubmitButton pending={pending}>Save</SubmitButton>
      </DialogFooter>
    </form>
  );
}
