'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  computeTaxLine,
  dec,
  INVOICE_KIND_LABELS,
  sumTaxLines,
  type InvoiceKind,
  type TaxLineResult,
  type TaxSpec,
} from '@erp/shared';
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
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { PartyPicker, type PartyOption } from '@/features/parties/components/party-picker';
import { ProductPicker } from '@/features/products/components/product-picker';
import type { ProductSearchResult } from '@/features/products/actions';
import { cn } from '@/lib/utils';
import { getLineTaxSpecs, getPartyOutstanding, postInvoice, saveInvoice } from '../actions';
import { sectionOf } from '../config';

export interface EditorLine {
  key: string;
  product: ProductSearchResult | null;
  unitId: string;
  qty: string;
  rate: string;
  discount: string;
  description?: string;
  originalLineId?: string;
  /** For returns: the most that can be returned (in this line's unit). */
  maxQty?: number;
}

export interface EditorInitial {
  id?: string;
  party: PartyOption | null;
  warehouseId: string;
  docDate: string;
  dueDate: string;
  priceIncludesTax: boolean;
  supplierReference: string;
  notes: string;
  terms: string;
  lines: EditorLine[];
}

let seq = 0;
const newKey = () => `l${String(++seq)}`;
export const blankLine = (): EditorLine => ({
  key: newKey(),
  product: null,
  unitId: '',
  qty: '1',
  rate: '0',
  discount: '0',
});
const isNum = (v: string) => /^-?\d+(\.\d+)?$/.test(v.trim());

export function InvoiceEditor({
  kind,
  initial,
  warehouses,
}: {
  kind: InvoiceKind;
  initial: EditorInitial;
  warehouses: { id: string; name: string; is_default: boolean }[];
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const router = useRouter();
  const isReturn = kind === 'credit_note' || kind === 'debit_note';
  const isSaleSide = kind === 'sale' || kind === 'quotation' || kind === 'credit_note';
  const role = isSaleSide ? 'customer' : 'supplier';

  const [party, setParty] = React.useState<PartyOption | null>(initial.party);
  const [warehouseId, setWarehouseId] = React.useState(
    initial.warehouseId || warehouses.find((w) => w.is_default)?.id || '',
  );
  const [docDate, setDocDate] = React.useState(initial.docDate);
  const [dueDate, setDueDate] = React.useState(initial.dueDate);
  const dueTouched = React.useRef(!!initial.dueDate);
  const [inclusive, setInclusive] = React.useState(initial.priceIncludesTax);
  const [supplierRef, setSupplierRef] = React.useState(initial.supplierReference);
  const [notes, setNotes] = React.useState(initial.notes);
  const [terms, setTerms] = React.useState(initial.terms);
  const [lines, setLines] = React.useState<EditorLine[]>(
    initial.lines.length ? initial.lines : [blankLine()],
  );
  const [specs, setSpecs] = React.useState<Record<string, TaxSpec[]>>({});
  const [outstanding, setOutstanding] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [confirmPost, setConfirmPost] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const rowRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const focusKey = React.useRef<string | null>(null);

  // Due date follows the party's payment terms until edited.
  React.useEffect(() => {
    if (dueTouched.current || !party || kind === 'quotation' || !docDate) return;
    const d = new Date(`${docDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + (party.payment_terms_days || 0));
    setDueDate(d.toISOString().slice(0, 10));
  }, [party, docDate, kind]);

  // Credit-limit warning data.
  React.useEffect(() => {
    if (!party || !isSaleSide || party.credit_limit === null) {
      setOutstanding(null);
      return;
    }
    void getPartyOutstanding({ organizationId: org.id, partyId: party.id }).then((r) => {
      setOutstanding(r.ok ? r.data.outstanding : null);
    });
  }, [party, isSaleSide, org.id]);

  // Fetch tax specs for every product/party/date combination in use.
  const specKey = (productId: string) => `${productId}|${party?.id ?? ''}|${docDate}`;
  React.useEffect(() => {
    if (!party || !docDate) return;
    const missing = [
      ...new Set(lines.map((l) => l.product?.id).filter((x): x is string => !!x)),
    ].filter((p) => !(specKey(p) in specs));
    if (missing.length === 0) return;
    let cancelled = false;
    void Promise.all(
      missing.map((productId) =>
        getLineTaxSpecs({
          organizationId: org.id,
          productId,
          partyId: party.id,
          kind,
          date: docDate,
        }).then((r) => [productId, r] as const),
      ),
    ).then((res) => {
      if (cancelled) return;
      setSpecs((s) => {
        const next = { ...s };
        for (const [productId, r] of res) next[specKey(productId)] = r.ok ? r.data : [];
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- specKey derives from these
  }, [lines, party, docDate, org.id, kind]);

  React.useEffect(() => {
    if (focusKey.current) {
      rowRefs.current[focusKey.current]?.focus();
      focusKey.current = null;
    }
  }, [lines]);

  const update = (key: string, patch: Partial<EditorLine>) => {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const priceFor = (p: ProductSearchResult, unitId: string) => {
    const u = p.units.find((x) => x.unitId === unitId);
    const base = isSaleSide ? p.saleRate : p.purchaseRate;
    return u ? dec(base).times(u.factor).toDecimalPlaces(4).toString() : String(base);
  };

  const setProduct = (key: string, p: ProductSearchResult | null) => {
    if (!p) return;
    const unit = p.units.find((u) => u.isBase) ?? p.units[0];
    update(key, { product: p, unitId: unit?.unitId ?? '', rate: priceFor(p, unit?.unitId ?? '') });
  };

  const setUnit = (l: EditorLine, unitId: string) => {
    update(l.key, {
      unitId,
      ...(l.product && !isReturn ? { rate: priceFor(l.product, unitId) } : {}),
    });
  };

  const addLine = () => {
    const nl = blankLine();
    focusKey.current = nl.key;
    setLines((ls) => [...ls, nl]);
  };

  const onRowKey = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (index === lines.length - 1) {
      if (!isReturn) addLine();
    } else {
      const next = lines[index + 1];
      if (next) rowRefs.current[next.key]?.focus();
    }
  };

  // Live line results (same engine as the database).
  const results: (TaxLineResult | null)[] = lines.map((l) => {
    if (!l.product || !isNum(l.qty) || !isNum(l.rate)) return null;
    const unit = l.product.units.find((u) => u.unitId === l.unitId);
    const sp = specs[specKey(l.product.id)];
    if (!unit || !sp) return null;
    try {
      return computeTaxLine({
        qty: l.qty,
        factor: unit.factor,
        rate: l.rate,
        discount: isNum(l.discount) ? l.discount : '0',
        inclusive,
        taxes: sp,
      });
    } catch {
      return null;
    }
  });
  const ready = results.filter((r): r is TaxLineResult => r !== null);
  const totals = sumTaxLines(ready);
  const overLimit =
    party?.credit_limit !== null && party?.credit_limit !== undefined && outstanding !== null
      ? dec(outstanding).plus(totals.grandTotal).gt(party.credit_limit)
      : false;

  const payload = () => ({
    organizationId: org.id,
    ...(initial.id && { id: initial.id }),
    kind,
    partyId: party?.id ?? '',
    warehouseId,
    docDate,
    dueDate,
    priceIncludesTax: inclusive,
    supplierReference: supplierRef,
    notes,
    terms,
    lines: lines
      .filter((l) => l.product)
      .map((l) => ({
        productId: l.product?.id ?? '',
        unitId: l.unitId,
        qty: l.qty.trim(),
        rate: l.rate.trim(),
        discount: l.discount.trim(),
        description: l.description ?? '',
        originalLineId: l.originalLineId ?? '',
      })),
  });

  const save = (post: boolean) => {
    setErrors({});
    setFormError(null);
    if (!party) {
      setErrors({ partyId: [`Choose a ${role}`] });
      return;
    }
    startTransition(async () => {
      const res = await saveInvoice(payload());
      if (!res.ok) {
        setErrors(res.error.fieldErrors ?? {});
        setFormError(
          res.error.fieldErrors ? 'Please fix the highlighted fields.' : res.error.message,
        );
        return;
      }
      const id = res.data.id;
      if (post) {
        const p = await postInvoice({ organizationId: org.id, id });
        if (!p.ok) {
          toast.error(`Saved as draft, but posting failed: ${p.error.message}`);
          router.push(`/${org.slug}/${sectionOf(kind)}/${id}`);
          return;
        }
        toast.success(`${INVOICE_KIND_LABELS[kind]} ${p.data.number ?? ''} posted`);
      } else {
        toast.success('Draft saved');
      }
      router.push(`/${org.slug}/${sectionOf(kind)}/${id}`);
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
            id="ie-party"
            label={role === 'customer' ? 'Customer' : 'Supplier'}
            required
            className="lg:col-span-2"
            error={err('partyId')}
          >
            <PartyPicker
              id="ie-party"
              role={role}
              value={party}
              onChange={setParty}
              invalid={!!err('partyId')}
              disabled={isReturn}
            />
          </FormField>
          <FormField
            id="ie-date"
            label={kind === 'purchase' ? 'Supplier invoice date' : 'Date'}
            required
            error={err('docDate')}
          >
            <Input
              id="ie-date"
              type="date"
              value={docDate}
              onChange={(e) => {
                setDocDate(e.target.value);
              }}
            />
          </FormField>
          <FormField
            id="ie-due"
            label={kind === 'quotation' ? 'Valid until' : 'Due date'}
            error={err('dueDate')}
          >
            <Input
              id="ie-due"
              type="date"
              value={dueDate}
              onChange={(e) => {
                dueTouched.current = true;
                setDueDate(e.target.value);
              }}
            />
          </FormField>
          {kind !== 'quotation' && (
            <FormField id="ie-wh" label="Warehouse" required error={err('warehouseId')}>
              <NativeSelect
                id="ie-wh"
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
          )}
          {kind === 'purchase' && (
            <FormField id="ie-ref" label="Supplier invoice no." error={err('supplierReference')}>
              <Input
                id="ie-ref"
                value={supplierRef}
                onChange={(e) => {
                  setSupplierRef(e.target.value);
                }}
              />
            </FormField>
          )}
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={inclusive}
              disabled={isReturn}
              onChange={(e) => {
                setInclusive(e.target.checked);
              }}
            />
            Prices include tax
          </label>
          {party && (
            <p className="self-end pb-2 text-sm text-muted-foreground lg:col-span-1">
              {party.tax_status === 'registered'
                ? 'Registered'
                : 'Unregistered — further tax may apply'}
            </p>
          )}
        </CardContent>
      </Card>

      {overLimit && (
        <Alert>
          <AlertTriangle />
          <div>
            Credit limit {fmt.money(party?.credit_limit)} would be exceeded: outstanding{' '}
            {fmt.money(outstanding)} + this document {fmt.money(totals.grandTotal)}. You can still
            post.
          </div>
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Lines</CardTitle>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Tab between fields · Enter for a new line
          </span>
        </CardHeader>
        <CardContent className="px-0 sm:px-6">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-sm" aria-label="Document lines">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="w-8 px-2 py-2 font-medium">#</th>
                  <th className="min-w-56 px-2 py-2 font-medium">Product</th>
                  <th className="w-24 px-2 py-2 font-medium">Unit</th>
                  <th className="w-28 px-2 py-2 text-right font-medium">Qty</th>
                  <th className="w-32 px-2 py-2 text-right font-medium">Rate</th>
                  <th className="w-28 px-2 py-2 text-right font-medium">Discount</th>
                  <th className="w-32 px-2 py-2 text-right font-medium">Value</th>
                  <th className="w-28 px-2 py-2 text-right font-medium">Tax</th>
                  <th className="w-32 px-2 py-2 text-right font-medium">Total</th>
                  <th className="w-10 px-2 py-2">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => {
                  const r = results[i];
                  const rowLabel = `Line ${String(i + 1)}`;
                  return (
                    <tr
                      key={l.key}
                      className="border-b align-top last:border-0"
                      onKeyDown={(e) => {
                        onRowKey(e, i);
                      }}
                    >
                      <td className="px-2 py-2 pt-4 text-muted-foreground tabular-nums">{i + 1}</td>
                      <td className="px-2 py-2">
                        {isReturn ? (
                          <span className="block pt-2">{l.product?.name}</span>
                        ) : (
                          <ProductPicker
                            id={`ie-p-${l.key}`}
                            value={l.product}
                            onChange={(p) => {
                              setProduct(l.key, p);
                            }}
                            invalid={!!lineErr(i, 'productId')}
                            ref={(el) => {
                              rowRefs.current[l.key] = el;
                            }}
                            ariaLabel={`${rowLabel} product`}
                          />
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <NativeSelect
                          aria-label={`${rowLabel} unit`}
                          value={l.unitId}
                          disabled={!l.product || isReturn}
                          onChange={(e) => {
                            setUnit(l, e.target.value);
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
                          aria-label={`${rowLabel} quantity`}
                          inputMode="decimal"
                          className="text-right"
                          value={l.qty}
                          aria-invalid={
                            !!lineErr(i, 'qty') ||
                            (l.maxQty !== undefined && Number(l.qty) > l.maxQty)
                          }
                          onChange={(e) => {
                            update(l.key, { qty: e.target.value });
                          }}
                        />
                        {l.maxQty !== undefined && (
                          <span className="mt-1 block text-right text-xs text-muted-foreground">
                            max {l.maxQty}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          aria-label={`${rowLabel} rate`}
                          inputMode="decimal"
                          className="text-right"
                          value={l.rate}
                          disabled={isReturn}
                          onChange={(e) => {
                            update(l.key, { rate: e.target.value });
                          }}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          aria-label={`${rowLabel} discount`}
                          inputMode="decimal"
                          className="text-right"
                          value={l.discount}
                          disabled={isReturn}
                          onChange={(e) => {
                            update(l.key, { discount: e.target.value });
                          }}
                        />
                      </td>
                      <td className="px-2 py-2 pt-4 text-right tabular-nums">
                        {r ? fmt.amount(r.value) : '—'}
                      </td>
                      <td className="px-2 py-2 pt-4 text-right text-muted-foreground tabular-nums">
                        {r ? fmt.amount(r.totalAdded) : '—'}
                      </td>
                      <td className="px-2 py-2 pt-4 text-right font-medium tabular-nums">
                        {r ? fmt.amount(r.lineTotal) : '—'}
                      </td>
                      <td className="px-2 py-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${rowLabel.toLowerCase()}`}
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
          {!isReturn && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mx-2 mt-3 sm:mx-0"
              onClick={addLine}
            >
              <Plus /> Add line
            </Button>
          )}
          {err('lines') && (
            <p role="alert" className="mt-2 px-2 text-sm text-destructive sm:px-0">
              {err('lines')}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Card>
          <CardContent className="grid gap-4 pt-0">
            <FormField id="ie-notes" label="Notes" error={err('notes')}>
              <Textarea
                id="ie-notes"
                rows={2}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                }}
              />
            </FormField>
            {kind !== 'purchase' && !isReturn && (
              <FormField id="ie-terms" label="Terms & conditions" error={err('terms')}>
                <Textarea
                  id="ie-terms"
                  rows={2}
                  value={terms}
                  onChange={(e) => {
                    setTerms(e.target.value);
                  }}
                />
              </FormField>
            )}
          </CardContent>
        </Card>
        <Card aria-label="Totals">
          <CardContent className="grid gap-2 pt-0 text-sm">
            <div className="flex justify-between">
              <span>Value excl. tax</span>
              <span className="tabular-nums">{fmt.amount(totals.value)}</span>
            </div>
            {totals.byTax.map((t) => (
              <div key={t.code} className="flex justify-between text-muted-foreground">
                <span>{t.name}</span>
                <span className="tabular-nums">{fmt.amount(t.amount)}</span>
              </div>
            ))}
            <div className="mt-1 flex justify-between border-t pt-2 text-base font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{fmt.money(totals.grandTotal)}</span>
            </div>
            {totals.totalWithheld !== '0.00' && (
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Withheld at payment</span>
                <span className="tabular-nums">{fmt.amount(totals.totalWithheld)}</span>
              </div>
            )}
            {ready.length < lines.filter((l) => l.product).length && (
              <p className="text-xs text-muted-foreground">Calculating taxes…</p>
            )}
            <p className="text-xs text-muted-foreground">
              Final amounts are recalculated by the server when you save.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className={cn('flex flex-wrap justify-end gap-2')}>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => {
            save(false);
          }}
        >
          Save draft
        </Button>
        <Button
          type="button"
          disabled={pending}
          onClick={() => {
            setConfirmPost(true);
          }}
        >
          {kind === 'quotation' ? 'Save & issue' : 'Save & post'}
        </Button>
      </div>

      <AlertDialog open={confirmPost} onOpenChange={setConfirmPost}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {kind === 'quotation'
                ? 'Issue this quotation?'
                : `Post this ${INVOICE_KIND_LABELS[kind].toLowerCase()}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {kind === 'quotation'
                ? 'It gets a quotation number. You can still convert or cancel it later.'
                : 'It gets a permanent number, stock is updated and it can no longer be edited — only reversed with a credit or debit note.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                save(true);
              }}
            >
              {kind === 'quotation' ? 'Issue' : 'Post'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
