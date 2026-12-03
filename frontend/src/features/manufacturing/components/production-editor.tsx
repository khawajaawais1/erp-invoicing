'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { dec, productionCost, scaleRecipeQty } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { ProductPicker } from '@/features/products/components/product-picker';
import type { ProductSearchResult } from '@/features/products/actions';
import {
  completeProduction,
  loadMaterialStock,
  loadRecipeForOrder,
  saveProductionOrder,
} from '../actions';
import type { MaterialStock, RecipeForOrder } from '../shape';

interface Line {
  key: string;
  product: ProductSearchResult | null;
  unitId: string;
  qty: string;
  /** Follows the planned quantity until edited. */
  touched: boolean;
}
interface CostLine {
  key: string;
  description: string;
  amount: string;
}

export interface RecipeChoice {
  id: string;
  product_name: string;
  sku: string;
  version: number;
  output_qty: number;
  unit_code: string;
}

export interface ProductionEditorInitial {
  id?: string;
  recipeId: string;
  warehouseId: string;
  docDate: string;
  outputQty: string;
  outputUnitId: string;
  notes: string;
  lines: { product: ProductSearchResult; unitId: string; qty: string; touched: boolean }[];
  costs: { description: string; amount: string }[];
}

let seq = 0;
const newKey = () => `k${String(++seq)}`;
const isNum = (s: string) => /^\d+(\.\d+)?$/.test(s.trim());
const trimNum = (v: { toFixed: (n: number) => string }) =>
  v.toFixed(6).replace(/\.?0+$/, '') || '0';
const blankCost = (): CostLine => ({ key: newKey(), description: '', amount: '' });

export function ProductionEditor({
  recipes,
  warehouses,
  initial,
  showCost,
}: {
  recipes: RecipeChoice[];
  warehouses: { id: string; name: string; is_default: boolean }[];
  initial: ProductionEditorInitial;
  showCost: boolean;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const router = useRouter();
  const [recipeId, setRecipeId] = React.useState(initial.recipeId);
  const [recipe, setRecipe] = React.useState<RecipeForOrder | null>(null);
  const [warehouseId, setWarehouseId] = React.useState(
    initial.warehouseId || warehouses.find((w) => w.is_default)?.id || warehouses[0]?.id || '',
  );
  const [docDate, setDocDate] = React.useState(initial.docDate);
  // Default quantity = one batch of the chosen recipe, set synchronously (never after the
  // async recipe load, which could race with what the user is typing).
  const batchOf = (id: string) => {
    const r = recipes.find((x) => x.id === id);
    return r?.output_qty ? String(r.output_qty) : '';
  };
  const [outputQty, setOutputQty] = React.useState(
    initial.outputQty || (initial.id ? '' : batchOf(initial.recipeId)),
  );
  const [outputUnitId, setOutputUnitId] = React.useState(initial.outputUnitId);
  const [notes, setNotes] = React.useState(initial.notes);
  const [lines, setLines] = React.useState<Line[]>(() =>
    initial.lines.map((l) => ({ ...l, key: newKey() })),
  );
  const [costs, setCosts] = React.useState<CostLine[]>(() =>
    initial.costs.length ? initial.costs.map((c) => ({ ...c, key: newKey() })) : [blankCost()],
  );
  const [stock, setStock] = React.useState<MaterialStock>({ available: {}, avgCost: {} });
  const [loading, setLoading] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState(false);
  const [pending, start] = React.useTransition();
  // The first load of an existing draft keeps its saved lines.
  const keepLines = React.useRef(!!initial.id && initial.lines.length > 0);

  // Load the recipe and the stock of its materials in the chosen warehouse.
  React.useEffect(() => {
    if (!recipeId || !warehouseId) return;
    let cancelled = false;
    setLoading(true);
    void loadRecipeForOrder({ organizationId: org.id, recipeId, warehouseId }).then((r) => {
      if (cancelled) return;
      setLoading(false);
      if (!r.ok) {
        setFormError(r.error.message);
        return;
      }
      const rec = r.data.recipe;
      setRecipe(rec);
      // replace: a different warehouse means different stock (hand-added materials reload)
      setStock(r.data.stock);
      if (keepLines.current) {
        keepLines.current = false;
        return;
      }
      setOutputUnitId((u) =>
        rec.product.units.some((x) => x.unitId === u) ? u : rec.outputUnitId,
      );
      setOutputQty((q) => q || String(rec.outputQty));
      setLines(
        rec.lines.map((l) => ({
          key: newKey(),
          product: l.product,
          unitId: l.unitId,
          qty: '',
          touched: false,
        })),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [recipeId, warehouseId, org.id]);

  // Stock for materials added by hand.
  React.useEffect(() => {
    if (!warehouseId) return;
    const missing = lines
      .map((l) => l.product?.id)
      .filter((id): id is string => !!id && !(id in stock.available));
    if (missing.length === 0) return;
    void loadMaterialStock({ organizationId: org.id, warehouseId, productIds: missing }).then(
      (r) => {
        if (!r.ok) return;
        setStock((s) => ({
          available: { ...s.available, ...r.data.available },
          avgCost: { ...s.avgCost, ...r.data.avgCost },
        }));
      },
    );
  }, [lines, warehouseId, stock.available, org.id]);

  const outUnit = recipe?.product.units.find((u) => u.unitId === outputUnitId);
  const orderBase = outUnit && isNum(outputQty) ? dec(outputQty).times(outUnit.factor) : null;

  const plannedFor = (l: Line) => {
    if (!recipe || !orderBase || !l.product) return null;
    const r = recipe.lines.find((x) => x.product.id === l.product?.id && x.unitId === l.unitId);
    return r ? scaleRecipeQty(r.qty, recipe.outputQtyBase, orderBase, r.wastagePct) : null;
  };
  const qtyOf = (l: Line) => {
    if (l.touched) return l.qty;
    const p = plannedFor(l);
    return p ? trimNum(p) : l.qty;
  };
  const factorOf = (l: Line) => l.product?.units.find((u) => u.unitId === l.unitId)?.factor;

  const rows = lines.map((l) => {
    const qty = qtyOf(l);
    const f = factorOf(l);
    const base = f !== undefined && isNum(qty) ? dec(qty).times(f) : null;
    const avail = l.product ? stock.available[l.product.id] : undefined;
    return {
      l,
      qty,
      planned: plannedFor(l),
      base,
      availInUnit: avail !== undefined && f ? dec(avail).div(f) : null,
      short: base !== null && avail !== undefined && base.gt(avail),
    };
  });
  const anyShort = rows.some((r) => r.short);
  const estimate =
    showCost && orderBase
      ? productionCost(
          rows
            .filter((r) => r.base && r.l.product)
            .map((r) => ({
              qtyBase: r.base ?? 0,
              unitCost: stock.avgCost[r.l.product?.id ?? ''] ?? 0,
            })),
          costs.filter((c) => isNum(c.amount)).map((c) => c.amount),
          orderBase,
        )
      : null;

  const update = (key: string, patch: Partial<Line>) => {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const save = (complete: boolean) => {
    setErrors({});
    setFormError(null);
    start(async () => {
      const res = await saveProductionOrder({
        organizationId: org.id,
        ...(initial.id && { id: initial.id }),
        recipeId,
        warehouseId,
        docDate,
        outputQty: outputQty.trim(),
        outputUnitId,
        notes,
        lines: rows
          .filter((r) => r.l.product)
          .map((r) => ({
            productId: r.l.product?.id ?? '',
            unitId: r.l.unitId,
            qty: r.qty.trim(),
          })),
        costs: costs.map((c) => ({ description: c.description, amount: c.amount.trim() })),
      });
      if (!res.ok) {
        setConfirm(false);
        setErrors(res.error.fieldErrors ?? {});
        setFormError(
          res.error.fieldErrors ? 'Please fix the highlighted fields.' : res.error.message,
        );
        return;
      }
      const id = res.data.id;
      if (complete) {
        const c = await completeProduction({ organizationId: org.id, id });
        if (!c.ok) {
          toast.error(`Saved as draft, but completing failed: ${c.error.message}`);
          router.push(`/${org.slug}/manufacturing/${id}`);
          return;
        }
        toast.success(`Production ${c.data.number ?? ''} completed`);
      } else {
        toast.success('Draft saved');
      }
      router.push(`/${org.slug}/manufacturing/${id}`);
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

      <Card>
        <CardContent className="grid gap-4 pt-0 sm:grid-cols-2 lg:grid-cols-4">
          <FormField
            id="po-recipe"
            label="Product to make"
            required
            className="lg:col-span-2"
            error={err('recipeId')}
          >
            <NativeSelect
              id="po-recipe"
              value={recipeId}
              onChange={(e) => {
                setOutputQty(batchOf(e.target.value));
                setRecipeId(e.target.value);
              }}
            >
              <option value="">Choose a product…</option>
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.product_name} · {r.sku} (recipe v{r.version})
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="po-qty" label="Quantity to make" required error={err('outputQty')}>
            <Input
              id="po-qty"
              inputMode="decimal"
              className="text-right"
              value={outputQty}
              onChange={(e) => {
                setOutputQty(e.target.value);
              }}
            />
          </FormField>
          <FormField id="po-unit" label="Unit" required error={err('outputUnitId')}>
            <NativeSelect
              id="po-unit"
              value={outputUnitId}
              disabled={!recipe}
              onChange={(e) => {
                setOutputUnitId(e.target.value);
              }}
            >
              {recipe?.product.units.map((u) => (
                <option key={u.unitId} value={u.unitId}>
                  {u.code}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="po-wh" label="Warehouse" required error={err('warehouseId')}>
            <NativeSelect
              id="po-wh"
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
          <FormField id="po-date" label="Date" required error={err('docDate')}>
            <Input
              id="po-date"
              type="date"
              value={docDate}
              onChange={(e) => {
                setDocDate(e.target.value);
              }}
            />
          </FormField>
          <FormField id="po-notes" label="Notes" className="sm:col-span-2">
            <Textarea
              id="po-notes"
              rows={1}
              value={notes}
              placeholder="Batch number, shift, machine…"
              onChange={(e) => {
                setNotes(e.target.value);
              }}
            />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Materials used</CardTitle>
          <span className="text-xs text-muted-foreground">
            {loading
              ? 'Loading recipe…'
              : 'Planned comes from the recipe. Change the quantity if you used a different amount.'}
          </span>
        </CardHeader>
        <CardContent className="px-0 sm:px-6">
          {!recipeId ? (
            <p className="px-2 text-sm text-muted-foreground sm:px-0">
              Choose a product to see the materials it needs.
            </p>
          ) : (
            <>
              {err('lines') && (
                <p role="alert" className="mb-2 px-2 text-sm text-destructive sm:px-0">
                  {err('lines')}
                </p>
              )}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[46rem] text-sm" aria-label="Materials used">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="min-w-56 px-2 py-2 font-medium">Material</th>
                      <th className="w-24 px-2 py-2 font-medium">Unit</th>
                      <th className="w-28 px-2 py-2 text-right font-medium">Planned</th>
                      <th className="w-32 px-2 py-2 text-right font-medium">Used</th>
                      <th className="w-32 px-2 py-2 text-right font-medium">In stock</th>
                      <th className="w-10 px-2 py-2">
                        <span className="sr-only">Remove</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => {
                      const l = r.l;
                      const label = `Material ${String(i + 1)}`;
                      const inRecipe = r.planned !== null;
                      return (
                        <tr key={l.key} className="border-b align-top last:border-0">
                          <td className="px-2 py-2">
                            {inRecipe ? (
                              <span className="block pt-2">
                                {l.product?.name}{' '}
                                <span className="font-mono text-xs text-muted-foreground">
                                  {l.product?.sku}
                                </span>
                              </span>
                            ) : (
                              <ProductPicker
                                trackedOnly
                                ariaLabel={`${label} product`}
                                value={l.product}
                                invalid={!!lineErr(i, 'productId')}
                                onChange={(p) => {
                                  if (!p) return;
                                  const u = p.units.find((x) => x.isBase) ?? p.units[0];
                                  update(l.key, { product: p, unitId: u?.unitId ?? '' });
                                }}
                              />
                            )}
                          </td>
                          <td className="px-2 py-2">
                            <NativeSelect
                              aria-label={`${label} unit`}
                              value={l.unitId}
                              disabled={!l.product || inRecipe}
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
                          <td className="px-2 py-2 pt-4 text-right text-muted-foreground tabular-nums">
                            {r.planned ? fmt.qty(r.planned) : '—'}
                          </td>
                          <td className="px-2 py-2">
                            <Input
                              aria-label={`${label} quantity used`}
                              inputMode="decimal"
                              className="text-right"
                              value={r.qty}
                              aria-invalid={!!lineErr(i, 'qty') || r.short}
                              onChange={(e) => {
                                update(l.key, { qty: e.target.value, touched: true });
                              }}
                            />
                          </td>
                          <td className="px-2 py-2 pt-4 text-right tabular-nums">
                            {r.availInUnit === null ? (
                              '—'
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                {fmt.qty(r.availInUnit)}
                                {r.short && <Badge variant="warning">Short</Badge>}
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Remove ${label.toLowerCase()}`}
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
                    setLines((ls) => [
                      ...ls,
                      { key: newKey(), product: null, unitId: '', qty: '', touched: true },
                    ]);
                  }}
                >
                  <Plus /> Add material
                </Button>
              </div>
              {anyShort && (
                <p role="status" className="mt-3 px-2 text-sm text-warning sm:px-0">
                  Some materials are short in this warehouse. You can save a draft, but completing
                  needs enough stock (or a transfer from another warehouse first).
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {showCost && (
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <Card>
            <CardHeader>
              <CardTitle>Extra costs</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {costs.map((c, i) => (
                <div key={c.key} className="flex gap-2">
                  <Input
                    aria-label={`Extra cost ${String(i + 1)} description`}
                    placeholder="Labour, electricity, packing…"
                    value={c.description}
                    aria-invalid={!!err(`costs.${String(i)}.description`)}
                    onChange={(e) => {
                      setCosts((cs) =>
                        cs.map((x) =>
                          x.key === c.key ? { ...x, description: e.target.value } : x,
                        ),
                      );
                    }}
                  />
                  <Input
                    aria-label={`Extra cost ${String(i + 1)} amount`}
                    inputMode="decimal"
                    className="w-36 text-right"
                    placeholder="0"
                    value={c.amount}
                    onChange={(e) => {
                      setCosts((cs) =>
                        cs.map((x) => (x.key === c.key ? { ...x, amount: e.target.value } : x)),
                      );
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove extra cost ${String(i + 1)}`}
                    disabled={costs.length === 1}
                    onClick={() => {
                      setCosts((cs) => cs.filter((x) => x.key !== c.key));
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCosts((cs) => [...cs, blankCost()]);
                  }}
                >
                  <Plus /> Add cost
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card aria-label="Estimated cost" className="h-fit">
            <CardHeader>
              <CardTitle>Estimated cost</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              <div className="flex justify-between">
                <span>Materials</span>
                <span className="tabular-nums">{fmt.amount(estimate?.materialCost)}</span>
              </div>
              <div className="flex justify-between">
                <span>Extra costs</span>
                <span className="tabular-nums">{fmt.amount(estimate?.extraCost)}</span>
              </div>
              <div className="flex justify-between border-t pt-2 font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{fmt.money(estimate?.totalCost)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Per {recipe?.product.units.find((u) => u.isBase)?.code ?? 'unit'}</span>
                <span className="tabular-nums">{fmt.amount(estimate?.unitCost)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                At today&apos;s average stock costs. The final cost is fixed when you complete.
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => {
            router.back();
          }}
        >
          Cancel
        </Button>
        <Button
          variant="outline"
          disabled={pending || !recipeId}
          onClick={() => {
            save(false);
          }}
        >
          Save draft
        </Button>
        <Button
          disabled={pending || !recipeId}
          onClick={() => {
            setConfirm(true);
          }}
        >
          Save and complete
        </Button>
      </div>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Complete this production?</AlertDialogTitle>
            <AlertDialogDescription>
              The materials are taken out of stock and the finished product is added to stock at its
              production cost. The order gets a number and can then only be reversed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Back</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                save(true);
              }}
            >
              Complete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
