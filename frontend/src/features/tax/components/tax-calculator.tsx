'use client';
import * as React from 'react';
import { Calculator } from 'lucide-react';
import { dec, type TaxLineResult } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FormField } from '@/components/shared/form-field';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { ProductPicker } from '@/features/products/components/product-picker';
import type { ProductSearchResult } from '@/features/products/actions';
import { previewTax } from '../actions';

/** Try the rules on a sample line — exactly the engine invoices will use. */
export function TaxCalculator() {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const [product, setProduct] = React.useState<ProductSearchResult | null>(null);
  const [unitId, setUnitId] = React.useState('');
  const [qty, setQty] = React.useState('1');
  const [rate, setRate] = React.useState('');
  const [discount, setDiscount] = React.useState('0');
  const [inclusive, setInclusive] = React.useState(false);
  const [buyer, setBuyer] = React.useState<'registered' | 'unregistered'>('registered');
  const [docKind, setDocKind] = React.useState<'sale' | 'purchase'>('sale');
  const [date, setDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [result, setResult] = React.useState<TaxLineResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const unit = product?.units.find((u) => u.unitId === unitId);
  const base = product?.units.find((u) => u.isBase);

  React.useEffect(() => {
    if (!product) return;
    const u = product.units.find((x) => x.isBase) ?? product.units[0];
    setUnitId(u?.unitId ?? '');
    setRate(String(docKind === 'sale' ? product.saleRate : product.purchaseRate));
    setResult(null);
  }, [product, docKind]);

  const onUnit = (id: string) => {
    const u = product?.units.find((x) => x.unitId === id);
    if (product && u)
      setRate(
        dec(docKind === 'sale' ? product.saleRate : product.purchaseRate)
          .times(u.factor)
          .toString(),
      );
    setUnitId(id);
  };

  const run = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!product) {
      setError('Choose a product');
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await previewTax({
        organizationId: org.id,
        productId: product.id,
        unitId,
        qty,
        rate,
        discount,
        inclusive,
        buyerStatus: buyer,
        docKind,
        date,
      });
      if (!res.ok) {
        setError(
          res.error.fieldErrors
            ? (Object.values(res.error.fieldErrors)[0]?.[0] ?? res.error.message)
            : res.error.message,
        );
        setResult(null);
        return;
      }
      setResult(res.data);
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calculator className="size-5" /> Tax calculator
        </CardTitle>
        <CardDescription>
          Check which rules apply and what a line will cost — the same engine invoices use.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form onSubmit={run} noValidate className="grid gap-3">
          <FormField id="tc-product" label="Product">
            <ProductPicker id="tc-product" value={product} onChange={setProduct} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="tc-doc" label="Document">
              <NativeSelect
                id="tc-doc"
                value={docKind}
                onChange={(e) => {
                  setDocKind(e.target.value as 'sale');
                }}
              >
                <option value="sale">Sale</option>
                <option value="purchase">Purchase</option>
              </NativeSelect>
            </FormField>
            <FormField id="tc-buyer" label={docKind === 'sale' ? 'Buyer' : 'Supplier'}>
              <NativeSelect
                id="tc-buyer"
                value={buyer}
                onChange={(e) => {
                  setBuyer(e.target.value as 'registered');
                }}
              >
                <option value="registered">Registered</option>
                <option value="unregistered">Unregistered</option>
              </NativeSelect>
            </FormField>
          </div>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <FormField id="tc-qty" label="Quantity">
              <Input
                id="tc-qty"
                inputMode="decimal"
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value);
                }}
              />
            </FormField>
            <FormField id="tc-unit" label="Unit">
              <NativeSelect
                id="tc-unit"
                value={unitId}
                disabled={!product}
                onChange={(e) => {
                  onUnit(e.target.value);
                }}
              >
                {product?.units.map((u) => (
                  <option key={u.unitId} value={u.unitId}>
                    {u.code}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="tc-rate" label={`Price per ${unit?.code ?? 'unit'}`}>
              <Input
                id="tc-rate"
                inputMode="decimal"
                value={rate}
                onChange={(e) => {
                  setRate(e.target.value);
                }}
              />
            </FormField>
            <FormField id="tc-disc" label="Discount (amount)">
              <Input
                id="tc-disc"
                inputMode="decimal"
                value={discount}
                onChange={(e) => {
                  setDiscount(e.target.value);
                }}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            <FormField id="tc-date" label="Date">
              <Input
                id="tc-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                }}
              />
            </FormField>
            <label className="flex h-9 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={inclusive}
                onChange={(e) => {
                  setInclusive(e.target.checked);
                }}
              />
              Price includes tax
            </label>
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? 'Calculating…' : 'Calculate'}
          </Button>
        </form>
        {error && <Alert variant="destructive">{error}</Alert>}
        {result && (
          <Table aria-label="Tax breakdown">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Base</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Value excl. tax</TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">
                  {fmt.qty(result.qtyBase, base?.code)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {fmt.amount(result.value)}
                </TableCell>
              </TableRow>
              {result.taxes.map((t) => (
                <TableRow key={t.code}>
                  <TableCell>
                    {t.name}{' '}
                    <span className="text-xs text-muted-foreground">
                      {t.isExempt
                        ? ''
                        : t.kind === 'percentage'
                          ? `${String(t.rate)}%`
                          : `${fmt.amount(t.amountPerUnit)}/unit`}
                    </span>
                    {t.isExempt && (
                      <Badge variant="outline" className="ml-1">
                        Exempt
                      </Badge>
                    )}
                    {t.treatment === 'withheld' && (
                      <Badge variant="warning" className="ml-1">
                        Withheld
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">
                    {t.kind === 'percentage' ? fmt.amount(t.base) : fmt.qty(t.base)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{fmt.amount(t.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2} className="font-semibold">
                  Line total
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  {fmt.money(result.lineTotal)}
                </TableCell>
              </TableRow>
              {result.totalWithheld !== '0.00' && (
                <TableRow>
                  <TableCell colSpan={2} className="text-muted-foreground">
                    Withheld at payment
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">
                    {fmt.amount(result.totalWithheld)}
                  </TableCell>
                </TableRow>
              )}
            </TableFooter>
          </Table>
        )}
        {product && !result && !error && (
          <p className="text-xs text-muted-foreground">
            Base unit: {base?.code}. Price auto-fills from the product&apos;s {docKind} rate.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
