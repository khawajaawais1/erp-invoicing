'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Ban, CheckCircle2, Copy, Pencil, Trash2, Undo2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { INVOICE_KIND_LABELS, type InvoiceKind, type InvoiceStatus } from '@erp/shared';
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
import { OwnerDeleteButton } from '@/components/shared/owner-delete-button';
import {
  cancelInvoice,
  convertQuotation,
  createReturnNote,
  deleteInvoiceDraft,
  postInvoice,
} from '../actions';
import { sectionOf } from '../config';

export interface ReturnableLine {
  id: string;
  line_no: number;
  product_name: string;
  unit_code: string;
  qty: number;
  returned_qty: number;
}

type Dlg = null | 'post' | 'delete' | 'cancel' | 'return' | 'convert';

export function DocumentActions({
  id,
  kind,
  status,
  number,
  canWrite,
  lines,
  credited,
  payHref,
}: {
  /** Link to record a payment against this invoice (when allowed and outstanding). */
  payHref?: string;
  id: string;
  kind: InvoiceKind;
  status: InvoiceStatus;
  number: string | null;
  canWrite: boolean;
  lines: ReturnableLine[];
  credited: number;
}) {
  const { org } = useOrg();
  const fmt = useOrgFormat();
  const router = useRouter();
  const [dlg, setDlg] = React.useState<Dlg>(null);
  const [reason, setReason] = React.useState('');
  const [qtys, setQtys] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const section = sectionOf(kind);
  const isQuote = kind === 'quotation';
  const isNote = kind === 'credit_note' || kind === 'debit_note';
  const label = INVOICE_KIND_LABELS[kind].toLowerCase();

  if (!canWrite) {
    return payHref ? (
      <Button asChild>
        <Link href={payHref}>
          <Wallet /> Record payment
        </Link>
      </Button>
    ) : null;
  }

  const open = (d: Dlg) => {
    setError(null);
    setReason('');
    if (d === 'return') {
      setQtys(
        Object.fromEntries(
          lines.map((l) => [l.id, String(Math.max(0, +(l.qty - l.returned_qty).toFixed(6)))]),
        ),
      );
    }
    setDlg(d);
  };

  const run = (
    fn: () => Promise<{ ok: boolean; error?: { message: string }; data?: unknown }>,
    onOk: (data: unknown) => void,
  ) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) {
        setError(r.error?.message ?? 'Something went wrong');
        return;
      }
      setDlg(null);
      onOk(r.data);
      router.refresh();
    });
  };

  const remaining = lines.some((l) => l.qty - l.returned_qty > 1e-9);

  return (
    <div className="flex flex-wrap gap-2">
      {status === 'draft' && (
        <>
          <Button variant="outline" asChild>
            <Link href={`/${org.slug}/${section}/${id}/edit`}>
              <Pencil /> Edit
            </Link>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              open('delete');
            }}
          >
            <Trash2 /> Delete
          </Button>
          <Button
            onClick={() => {
              open('post');
            }}
          >
            <CheckCircle2 /> {isQuote ? 'Issue' : 'Post'}
          </Button>
        </>
      )}
      {isQuote && status === 'posted' && (
        <>
          <Button
            variant="outline"
            onClick={() => {
              open('cancel');
            }}
          >
            <Ban /> Cancel
          </Button>
          <Button
            onClick={() => {
              open('convert');
            }}
          >
            <Copy /> Convert to invoice
          </Button>
        </>
      )}
      {payHref && (
        <Button asChild>
          <Link href={payHref}>
            <Wallet /> {kind === 'sale' ? 'Record receipt' : 'Record payment'}
          </Link>
        </Button>
      )}
      {(kind === 'sale' || kind === 'purchase') && status !== 'draft' && status !== 'cancelled' && (
        <>
          {remaining && (
            <Button
              variant="outline"
              onClick={() => {
                open('return');
              }}
            >
              <Undo2 /> {kind === 'sale' ? 'Return (credit note)' : 'Return (debit note)'}
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => {
              open('cancel');
            }}
          >
            <Ban /> Cancel invoice
          </Button>
        </>
      )}
      {status !== 'draft' && (
        <OwnerDeleteButton
          kind="invoice"
          id={id}
          label={number ?? label}
          redirectTo={`${section}${isNote ? `?type=${kind}` : ''}`}
        />
      )}

      <AlertDialog
        open={dlg === 'post' || dlg === 'delete' || dlg === 'convert'}
        onOpenChange={(o) => {
          if (!o) setDlg(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dlg === 'post'
                ? isQuote
                  ? 'Issue this quotation?'
                  : `Post this ${label}?`
                : dlg === 'delete'
                  ? 'Delete this draft?'
                  : 'Convert to a sales invoice?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dlg === 'post'
                ? isQuote
                  ? 'It gets a quotation number.'
                  : isNote
                    ? 'It gets a permanent number and stock is moved back. It cannot be edited afterwards.'
                    : 'It gets a permanent number, stock is updated and it can no longer be edited — only reversed with a credit or debit note.'
                : dlg === 'delete'
                  ? 'The draft is removed. No number has been used.'
                  : 'A draft invoice is created with the same lines, at today’s tax rates. The quotation is marked converted.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Back</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                if (dlg === 'post') {
                  run(
                    () => postInvoice({ organizationId: org.id, id }),
                    (d) => {
                      toast.success(
                        `${INVOICE_KIND_LABELS[kind]} ${(d as { number?: string }).number ?? ''} ${isQuote ? 'issued' : 'posted'}`,
                      );
                    },
                  );
                } else if (dlg === 'delete') {
                  run(
                    () => deleteInvoiceDraft({ organizationId: org.id, id }),
                    () => {
                      toast.success('Draft deleted');
                      router.push(`/${org.slug}/${section}${isNote ? `?type=${kind}` : ''}`);
                    },
                  );
                } else {
                  run(
                    () => convertQuotation({ organizationId: org.id, id }),
                    (d) => {
                      toast.success('Draft invoice created');
                      router.push(`/${org.slug}/sales/${(d as { id: string }).id}/edit`);
                    },
                  );
                }
              }}
            >
              {dlg === 'post'
                ? isQuote
                  ? 'Issue'
                  : 'Post'
                : dlg === 'delete'
                  ? 'Delete'
                  : 'Convert'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={dlg === 'cancel'}
        onOpenChange={(o) => {
          if (!o) setDlg(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel {number ?? label}?</DialogTitle>
            <DialogDescription>
              {isQuote
                ? 'The quotation is marked cancelled.'
                : `A ${kind === 'sale' ? 'credit' : 'debit'} note is posted for everything not yet returned${credited > 0 ? ` (${fmt.money(credited)} already credited)` : ''}, stock is reversed and the invoice is marked cancelled. This cannot be undone.`}
            </DialogDescription>
          </DialogHeader>
          <FormField id="cancel-reason" label="Reason" required error={error ?? undefined}>
            <Textarea
              id="cancel-reason"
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
                run(
                  () => cancelInvoice({ organizationId: org.id, id, reason }),
                  () => {
                    toast.success('Cancelled');
                  },
                );
              }}
            >
              Cancel {isQuote ? 'quotation' : 'invoice'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dlg === 'return'}
        onOpenChange={(o) => {
          if (!o) setDlg(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{kind === 'sale' ? 'Customer return' : 'Return to supplier'}</DialogTitle>
            <DialogDescription>
              Creates a draft {kind === 'sale' ? 'credit' : 'debit'} note at the original rates and
              taxes. Review it, then post.
            </DialogDescription>
          </DialogHeader>
          <table className="w-full text-sm" aria-label="Quantities to return">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 font-medium">Product</th>
                <th className="py-2 text-right font-medium">Sold</th>
                <th className="py-2 text-right font-medium">Returned</th>
                <th className="w-32 py-2 text-right font-medium">Return now</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const max = +(l.qty - l.returned_qty).toFixed(6);
                return (
                  <tr key={l.id} className="border-b last:border-0">
                    <td className="py-2">{l.product_name}</td>
                    <td className="py-2 text-right tabular-nums">
                      {l.qty} {l.unit_code}
                    </td>
                    <td className="py-2 text-right text-muted-foreground tabular-nums">
                      {l.returned_qty}
                    </td>
                    <td className="py-2">
                      <Input
                        aria-label={`Return quantity for ${l.product_name}`}
                        inputMode="decimal"
                        className="text-right"
                        disabled={max <= 0}
                        value={qtys[l.id] ?? '0'}
                        onChange={(e) => {
                          setQtys((q) => ({ ...q, [l.id]: e.target.value }));
                        }}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <FormField id="return-reason" label="Reason">
            <Input
              id="return-reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
              }}
            />
          </FormField>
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
              disabled={pending}
              onClick={() => {
                run(
                  () =>
                    createReturnNote({
                      organizationId: org.id,
                      id,
                      reason,
                      lines: Object.entries(qtys).map(([originalLineId, qty]) => ({
                        originalLineId,
                        qty: qty.trim() || '0',
                      })),
                    }),
                  (d) => {
                    toast.success('Draft return created');
                    router.push(`/${org.slug}/${section}/${(d as { id: string }).id}`);
                  },
                );
              }}
            >
              Create draft note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
