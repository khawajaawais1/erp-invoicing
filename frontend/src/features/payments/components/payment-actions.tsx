'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Ban, Link2 } from 'lucide-react';
import { toast } from 'sonner';
import { autoAllocate, dec, type PaymentDirection } from '@erp/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import { useOrg, useOrgFormat } from '@/components/shared/org-context';
import { allocatePayment, getOpenInvoices, voidPayment } from '../actions';
import type { OpenInvoice } from '../queries';

export function PaymentActions({
  id,
  number,
  direction,
  partyId,
  unallocated,
  isVoid,
}: {
  id: string;
  number: string;
  direction: PaymentDirection;
  partyId: string;
  unallocated: number;
  isVoid: boolean;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const router = useRouter();
  const [dlg, setDlg] = React.useState<null | 'void' | 'allocate'>(null);
  const [reason, setReason] = React.useState('');
  const [invoices, setInvoices] = React.useState<OpenInvoice[] | null>(null);
  const [alloc, setAlloc] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();

  if (isVoid) return null;

  const openAllocate = () => {
    setError(null);
    setDlg('allocate');
    setInvoices(null);
    void getOpenInvoices({ organizationId: org.id, partyId, direction }).then((r) => {
      const list = r.ok ? r.data : [];
      setInvoices(list);
      setAlloc(
        autoAllocate(
          String(unallocated),
          list.map((i) => ({ id: i.id, balance: i.balance ?? 0 })),
        ),
      );
    });
  };

  const allocated = Object.values(alloc).reduce(
    (s, v) => (/^\d+(\.\d{1,2})?$/.test(v) ? s.plus(v) : s),
    dec(0),
  );

  return (
    <div className="flex flex-wrap gap-2">
      {unallocated > 0 && (
        <Button variant="outline" onClick={openAllocate}>
          <Link2 /> Allocate {fmt.amount(unallocated)}
        </Button>
      )}
      <Button
        variant="outline"
        onClick={() => {
          setError(null);
          setReason('');
          setDlg('void');
        }}
      >
        <Ban /> Void
      </Button>

      <Dialog
        open={dlg === 'void'}
        onOpenChange={(o) => {
          if (!o) setDlg(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Void {number}?</DialogTitle>
            <DialogDescription>
              Its allocations are reversed and the invoices become outstanding again. The number is
              kept. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <FormField id="void-reason" label="Reason" required error={error ?? undefined}>
            <Textarea
              id="void-reason"
              rows={2}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
              }}
            />
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setDlg(null);
              }}
            >
              Back
            </Button>
            <Button
              variant="destructive"
              disabled={pending || reason.trim().length < 3}
              onClick={() => {
                start(async () => {
                  const r = await voidPayment({ organizationId: org.id, id, reason });
                  if (!r.ok) {
                    setError(r.error.message);
                    return;
                  }
                  toast.success(`${number} voided`);
                  setDlg(null);
                  router.refresh();
                });
              }}
            >
              Void
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dlg === 'allocate'}
        onOpenChange={(o) => {
          if (!o) setDlg(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Allocate on-account amount</DialogTitle>
            <DialogDescription>
              {fmt.money(unallocated)} is available. Oldest invoices are filled first; adjust as
              needed.
            </DialogDescription>
          </DialogHeader>
          {invoices === null ? (
            <p className="text-sm text-muted-foreground">Loading open invoices…</p>
          ) : invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              There are no open invoices for this party.
            </p>
          ) : (
            <table className="w-full text-sm" aria-label="Open invoices">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 font-medium">Invoice</th>
                  <th className="py-2 font-medium">Due</th>
                  <th className="py-2 text-right font-medium">Outstanding</th>
                  <th className="w-36 py-2 text-right font-medium">Allocate</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id} className="border-b last:border-0">
                    <td className="py-2 font-mono">{i.number}</td>
                    <td className="py-2">{fmt.date(i.due_date)}</td>
                    <td className="py-2 text-right tabular-nums">{fmt.amount(i.balance)}</td>
                    <td className="py-2">
                      <Input
                        aria-label={`Allocate to ${i.number ?? ''}`}
                        inputMode="decimal"
                        className="text-right"
                        value={alloc[i.id] ?? ''}
                        onChange={(e) => {
                          setAlloc((a) => ({ ...a, [i.id]: e.target.value }));
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="text-sm text-muted-foreground">
            Allocating {fmt.amount(allocated.toFixed(2))} of {fmt.amount(unallocated)}
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setDlg(null);
              }}
            >
              Back
            </Button>
            <Button
              disabled={pending || allocated.lte(0) || allocated.gt(unallocated)}
              onClick={() => {
                start(async () => {
                  const r = await allocatePayment({
                    organizationId: org.id,
                    id,
                    allocations: Object.entries(alloc)
                      .filter(([, v]) => v.trim())
                      .map(([invoiceId, amount]) => ({ invoiceId, amount: amount.trim() })),
                  });
                  if (!r.ok) {
                    setError(r.error.message);
                    return;
                  }
                  toast.success('Allocated');
                  setDlg(null);
                  router.refresh();
                });
              }}
            >
              Allocate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
