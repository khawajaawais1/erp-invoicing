'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  autoAllocate,
  dec,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type PaymentDirection,
  type PaymentMethod,
} from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { PartyPicker, type PartyOption } from '@/features/parties/components/party-picker';
import { getOpenInvoices, recordPayment } from '../actions';
import type { OpenInvoice } from '../queries';

const isMoney = (v: string) => /^\d+(\.\d{1,2})?$/.test(v.trim());

export function PaymentForm({
  direction,
  today,
  initialParty,
  initialInvoices,
  focusInvoiceId,
}: {
  direction: PaymentDirection;
  today: string;
  initialParty: PartyOption | null;
  initialInvoices: OpenInvoice[];
  focusInvoiceId?: string;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const router = useRouter();
  const isReceipt = direction === 'receipt';
  const [party, setParty] = React.useState<PartyOption | null>(initialParty);
  const [invoices, setInvoices] = React.useState<OpenInvoice[]>(initialInvoices);
  const [loading, setLoading] = React.useState(false);
  const focusInv = initialInvoices.find((i) => i.id === focusInvoiceId);
  const [date, setDate] = React.useState(today);
  const [method, setMethod] = React.useState<PaymentMethod>('bank_transfer');
  const [reference, setReference] = React.useState('');
  const [bankAccount, setBankAccount] = React.useState('');
  const [amount, setAmount] = React.useState(focusInv ? dec(focusInv.balance ?? 0).toFixed(2) : '');
  const [withheld, setWithheld] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [alloc, setAlloc] = React.useState<Record<string, string>>(
    focusInv ? { [focusInv.id]: dec(focusInv.balance ?? 0).toFixed(2) } : {},
  );
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();

  const changeParty = (p: PartyOption) => {
    setParty(p);
    setAlloc({});
    setLoading(true);
    void getOpenInvoices({ organizationId: org.id, partyId: p.id, direction }).then((r) => {
      setInvoices(r.ok ? r.data : []);
      setLoading(false);
    });
  };

  const total = (isMoney(amount) ? dec(amount) : dec(0)).plus(isMoney(withheld) ? withheld : 0);
  const allocated = Object.values(alloc).reduce((s, v) => (isMoney(v) ? s.plus(v) : s), dec(0));
  const onAccount = total.minus(allocated);

  const auto = () => {
    setAlloc(
      autoAllocate(
        total.toFixed(2),
        invoices.map((i) => ({ id: i.id, balance: i.balance ?? 0 })),
      ),
    );
  };

  const submit = () => {
    setErrors({});
    setFormError(null);
    if (!party) {
      setErrors({ partyId: [`Choose a ${isReceipt ? 'customer' : 'supplier'}`] });
      return;
    }
    start(async () => {
      const r = await recordPayment({
        organizationId: org.id,
        direction,
        partyId: party.id,
        paymentDate: date,
        method,
        reference,
        bankAccount,
        amount: amount.trim(),
        withheldAmount: withheld.trim(),
        notes,
        allocations: Object.entries(alloc)
          .filter(([, v]) => v.trim() !== '')
          .map(([invoiceId, v]) => ({ invoiceId, amount: v.trim() })),
      });
      if (!r.ok) {
        setErrors(r.error.fieldErrors ?? {});
        setFormError(r.error.fieldErrors ? 'Please fix the highlighted fields.' : r.error.message);
        return;
      }
      toast.success(`${isReceipt ? 'Receipt' : 'Payment'} ${r.data.number} saved`);
      router.push(`/${org.slug}/payments/${r.data.id}`);
      router.refresh();
    });
  };

  const err = (k: string) => errors[k]?.[0];

  return (
    <div className="grid gap-6">
      {formError && (
        <Alert variant="destructive">
          <AlertTriangle />
          <div>{formError}</div>
        </Alert>
      )}
      <Card>
        <CardContent className="grid items-start gap-4 pt-0 sm:grid-cols-2 lg:grid-cols-4">
          <FormField
            id="pf-party"
            label={isReceipt ? 'Received from' : 'Paid to'}
            required
            className="lg:col-span-2"
            error={err('partyId')}
          >
            <PartyPicker
              id="pf-party"
              role={isReceipt ? 'customer' : 'supplier'}
              value={party}
              onChange={changeParty}
              invalid={!!err('partyId')}
            />
          </FormField>
          <FormField id="pf-date" label="Date" required error={err('paymentDate')}>
            <Input
              id="pf-date"
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
              }}
            />
          </FormField>
          <FormField id="pf-method" label="Method" error={err('method')}>
            <NativeSelect
              id="pf-method"
              value={method}
              onChange={(e) => {
                setMethod(e.target.value as PaymentMethod);
              }}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField
            id="pf-amount"
            label={isReceipt ? 'Amount received' : 'Amount paid'}
            required
            error={err('amount')}
          >
            <Input
              id="pf-amount"
              inputMode="decimal"
              className="text-right"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value.replace(/[,\s]/g, ''));
              }}
            />
          </FormField>
          <FormField
            id="pf-withheld"
            label={isReceipt ? 'Tax withheld by customer' : 'Tax withheld by us'}
            hint="Income/sales tax deducted at source; settles the invoice like cash"
            error={err('withheldAmount')}
          >
            <Input
              id="pf-withheld"
              inputMode="decimal"
              className="text-right"
              value={withheld}
              onChange={(e) => {
                setWithheld(e.target.value.replace(/[,\s]/g, ''));
              }}
            />
          </FormField>
          <FormField
            id="pf-ref"
            label={method === 'cheque' ? 'Cheque no.' : 'Reference'}
            error={err('reference')}
          >
            <Input
              id="pf-ref"
              value={reference}
              onChange={(e) => {
                setReference(e.target.value);
              }}
            />
          </FormField>
          <FormField id="pf-bank" label="Bank / account" error={err('bankAccount')}>
            <Input
              id="pf-bank"
              value={bankAccount}
              onChange={(e) => {
                setBankAccount(e.target.value);
              }}
            />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Allocate to invoices</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={invoices.length === 0 || total.lte(0)}
            onClick={auto}
          >
            <Wand2 /> Oldest first
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto px-0 sm:px-6">
          {!party ? (
            <p className="px-2 text-sm text-muted-foreground sm:px-0">
              Choose a {isReceipt ? 'customer' : 'supplier'} to see their open invoices.
            </p>
          ) : loading ? (
            <p className="px-2 text-sm text-muted-foreground sm:px-0">Loading open invoices…</p>
          ) : invoices.length === 0 ? (
            <p className="px-2 text-sm text-muted-foreground sm:px-0">
              No open invoices. The full amount will be kept on account.
            </p>
          ) : (
            <table className="w-full min-w-[40rem] text-sm" aria-label="Open invoices">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-2 font-medium">Invoice</th>
                  <th className="px-2 py-2 font-medium">Date</th>
                  <th className="px-2 py-2 font-medium">Due</th>
                  <th className="px-2 py-2 text-right font-medium">Total</th>
                  <th className="px-2 py-2 text-right font-medium">Outstanding</th>
                  <th className="w-40 px-2 py-2 text-right font-medium">Allocate</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => {
                  const v = alloc[i.id] ?? '';
                  const over = isMoney(v) && dec(v).gt(i.balance ?? 0);
                  return (
                    <tr key={i.id} className="border-b last:border-0">
                      <td className="px-2 py-2 font-mono">{i.number}</td>
                      <td className="px-2 py-2">{fmt.date(i.doc_date)}</td>
                      <td className="px-2 py-2">
                        {fmt.date(i.due_date)}{' '}
                        {i.is_overdue && <Badge variant="warning">Overdue</Badge>}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {fmt.amount(i.grand_total)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{fmt.amount(i.balance)}</td>
                      <td className="px-2 py-2">
                        <Input
                          aria-label={`Allocate to ${i.number ?? ''}`}
                          inputMode="decimal"
                          className="text-right"
                          aria-invalid={over || (v !== '' && !isMoney(v))}
                          value={v}
                          onChange={(e) => {
                            setAlloc((a) => ({
                              ...a,
                              [i.id]: e.target.value.replace(/[,\s]/g, ''),
                            }));
                          }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {err('allocations') && (
            <p role="alert" className="mt-2 px-2 text-sm text-destructive sm:px-0">
              {err('allocations')}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Card>
          <CardContent className="pt-0">
            <FormField id="pf-notes" label="Notes" error={err('notes')}>
              <Textarea
                id="pf-notes"
                rows={2}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                }}
              />
            </FormField>
          </CardContent>
        </Card>
        <Card aria-label="Payment summary">
          <CardContent className="grid gap-2 pt-0 text-sm">
            <div className="flex justify-between">
              <span>{isReceipt ? 'Received' : 'Paid'}</span>
              <span className="tabular-nums">{fmt.amount(isMoney(amount) ? amount : 0)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Tax withheld</span>
              <span className="tabular-nums">{fmt.amount(isMoney(withheld) ? withheld : 0)}</span>
            </div>
            <div className="flex justify-between border-t pt-2 font-medium">
              <span>Total settled</span>
              <span className="tabular-nums">{fmt.money(total.toFixed(2))}</span>
            </div>
            <div className="flex justify-between">
              <span>Allocated</span>
              <span className="tabular-nums">{fmt.amount(allocated.toFixed(2))}</span>
            </div>
            <div
              className={
                onAccount.lt(0)
                  ? 'flex justify-between text-destructive'
                  : 'flex justify-between text-muted-foreground'
              }
            >
              <span>{onAccount.lt(0) ? 'Over-allocated' : 'Kept on account'}</span>
              <span className="tabular-nums">{fmt.amount(onAccount.abs().toFixed(2))}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button type="button" disabled={pending || onAccount.lt(0)} onClick={submit}>
          Save {isReceipt ? 'receipt' : 'payment'}
        </Button>
      </div>
    </div>
  );
}
