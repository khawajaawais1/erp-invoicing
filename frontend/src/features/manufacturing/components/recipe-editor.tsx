'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Info, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import { useOrg } from '@/components/shared/org-context';
import { ProductPicker } from '@/features/products/components/product-picker';
import type { ProductSearchResult } from '@/features/products/actions';
import { saveRecipe } from '../actions';

interface Line {
  key: string;
  product: ProductSearchResult | null;
  unitId: string;
  qty: string;
  wastagePct: string;
}

export interface RecipeEditorInitial {
  id?: string;
  version?: number;
  timesUsed?: number;
  product: ProductSearchResult | null;
  outputQty: string;
  outputUnitId: string;
  notes: string;
  lines: Omit<Line, 'key'>[];
}

let seq = 0;
const newKey = () => `l${String(++seq)}`;
const blank = (): Line => ({ key: newKey(), product: null, unitId: '', qty: '', wastagePct: '' });
const baseUnit = (p: ProductSearchResult) => p.units.find((u) => u.isBase) ?? p.units[0];

export function RecipeEditor({ initial }: { initial: RecipeEditorInitial }) {
  const { org } = useOrg();
  const router = useRouter();
  const [product, setProduct] = React.useState(initial.product);
  const [outputQty, setOutputQty] = React.useState(initial.outputQty);
  const [outputUnitId, setOutputUnitId] = React.useState(initial.outputUnitId);
  const [notes, setNotes] = React.useState(initial.notes);
  const [lines, setLines] = React.useState<Line[]>(
    initial.lines.length ? initial.lines.map((l) => ({ ...l, key: newKey() })) : [blank()],
  );
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const newVersion = !!initial.id && (initial.timesUsed ?? 0) > 0;

  const update = (key: string, patch: Partial<Line>) => {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const save = () => {
    setErrors({});
    setFormError(null);
    if (!product) {
      setErrors({ productId: ['Choose the product this recipe makes'] });
      return;
    }
    start(async () => {
      const res = await saveRecipe({
        organizationId: org.id,
        ...(initial.id && { id: initial.id }),
        productId: product.id,
        outputQty: outputQty.trim(),
        outputUnitId,
        notes,
        lines: lines
          .filter((l) => l.product)
          .map((l) => ({
            productId: l.product?.id ?? '',
            unitId: l.unitId,
            qty: l.qty.trim(),
            wastagePct: l.wastagePct.trim(),
          })),
      });
      if (!res.ok) {
        setErrors(res.error.fieldErrors ?? {});
        setFormError(
          res.error.fieldErrors ? 'Please fix the highlighted fields.' : res.error.message,
        );
        return;
      }
      toast.success(
        res.data.version > 1 && res.data.id !== initial.id
          ? `Recipe saved as version ${String(res.data.version)}`
          : 'Recipe saved',
      );
      router.push(`/${org.slug}/manufacturing/recipes/${res.data.id}`);
      router.refresh();
    });
  };

  const err = (k: string) => errors[k]?.[0];
  const lineErr = (i: number, k: string) => errors[`lines.${String(i)}.${k}`]?.[0];

  return (
    <div className="grid gap-6">
      {formError && (
        <Alert variant="destructive">
          <AlertTriangle />
          <div>{formError}</div>
        </Alert>
      )}
      {newVersion && (
        <Alert>
          <Info />
          <div>
            This recipe has been used in production. Saving creates version{' '}
            {(initial.version ?? 1) + 1}; version {initial.version} stays in the history of the
            orders that used it.
          </div>
        </Alert>
      )}

      <Card>
        <CardContent className="grid gap-4 pt-0 sm:grid-cols-2 lg:grid-cols-4">
          <FormField
            id="re-product"
            label="Product made"
            required
            className="lg:col-span-2"
            error={err('productId')}
          >
            <ProductPicker
              id="re-product"
              trackedOnly
              value={product}
              invalid={!!err('productId')}
              onChange={(p) => {
                if (!p || initial.id) return;
                setProduct(p);
                setOutputUnitId(baseUnit(p)?.unitId ?? '');
              }}
            />
          </FormField>
          <FormField id="re-qty" label="One batch makes" required error={err('outputQty')}>
            <Input
              id="re-qty"
              inputMode="decimal"
              className="text-right"
              value={outputQty}
              onChange={(e) => {
                setOutputQty(e.target.value);
              }}
            />
          </FormField>
          <FormField id="re-unit" label="Unit" required error={err('outputUnitId')}>
            <NativeSelect
              id="re-unit"
              value={outputUnitId}
              disabled={!product}
              onChange={(e) => {
                setOutputUnitId(e.target.value);
              }}
            >
              {product?.units.map((u) => (
                <option key={u.unitId} value={u.unitId}>
                  {u.code}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="re-notes" label="Notes" className="sm:col-span-2 lg:col-span-4">
            <Textarea
              id="re-notes"
              rows={2}
              value={notes}
              placeholder="Method, mixing order, quality checks…"
              onChange={(e) => {
                setNotes(e.target.value);
              }}
            />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Materials for one batch</CardTitle>
        </CardHeader>
        <CardContent className="px-0 sm:px-6">
          {err('lines') && (
            <p role="alert" className="mb-2 px-2 text-sm text-destructive sm:px-0">
              {err('lines')}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm" aria-label="Materials">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="w-8 px-2 py-2 font-medium">#</th>
                  <th className="min-w-56 px-2 py-2 font-medium">Material</th>
                  <th className="w-24 px-2 py-2 font-medium">Unit</th>
                  <th className="w-32 px-2 py-2 text-right font-medium">Qty</th>
                  <th className="w-28 px-2 py-2 text-right font-medium">Wastage %</th>
                  <th className="w-10 px-2 py-2">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => {
                  const label = `Material ${String(i + 1)}`;
                  return (
                    <tr key={l.key} className="border-b align-top last:border-0">
                      <td className="px-2 py-2 pt-4 text-muted-foreground tabular-nums">{i + 1}</td>
                      <td className="px-2 py-2">
                        <ProductPicker
                          trackedOnly
                          ariaLabel={`${label} product`}
                          value={l.product}
                          invalid={!!lineErr(i, 'productId')}
                          onChange={(p) => {
                            if (p) update(l.key, { product: p, unitId: baseUnit(p)?.unitId ?? '' });
                          }}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <NativeSelect
                          aria-label={`${label} unit`}
                          value={l.unitId}
                          disabled={!l.product}
                          onChange={(e) => {
                            update(l.key, { unitId: e.target.value });
                          }}
                        >
                          {l.product?.units.map((u) => (
                            <option key={u.unitId} value={u.unitId}>
                              {u.code}
                            </option>
                          ))}
                        </NativeSelect>
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          aria-label={`${label} quantity`}
                          inputMode="decimal"
                          className="text-right"
                          value={l.qty}
                          aria-invalid={!!lineErr(i, 'qty')}
                          onChange={(e) => {
                            update(l.key, { qty: e.target.value });
                          }}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          aria-label={`${label} wastage percent`}
                          inputMode="decimal"
                          className="text-right"
                          placeholder="0"
                          value={l.wastagePct}
                          aria-invalid={!!lineErr(i, 'wastagePct')}
                          onChange={(e) => {
                            update(l.key, { wastagePct: e.target.value });
                          }}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${label.toLowerCase()}`}
                          disabled={lines.length === 1}
                          onClick={() => {
                            setLines((ls) => ls.filter((x) => x.key !== l.key));
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 px-2 sm:px-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLines((ls) => [...ls, blank()]);
              }}
            >
              <Plus /> Add material
            </Button>
          </div>
          <p className="mt-3 px-2 text-xs text-muted-foreground sm:px-0">
            Wastage adds to what is taken from stock: 2 kg with 5% wastage uses 2.1 kg per batch.
          </p>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => {
            router.back();
          }}
        >
          Cancel
        </Button>
        <Button disabled={pending} onClick={save}>
          {pending ? 'Saving…' : 'Save recipe'}
        </Button>
      </div>
    </div>
  );
}
