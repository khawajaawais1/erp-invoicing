'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Ban, CheckCircle2, Pencil, Printer, Receipt, Truck, X } from 'lucide-react';
import { toast } from 'sonner';
import type { TripExpenseCategory, TripStatus } from '@erp/shared';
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
import { useOrg } from '@/components/shared/org-context';
import {
  cancelTrip,
  completeTrip,
  dispatchTrip,
  recordDelivery,
  saveTripExpenses,
} from '../actions';
import { ExpensesEditor, expensePayload, newExpense, type ExpenseLine } from './expenses-editor';

type Res = { ok: true; data: unknown } | { ok: false; error: { message: string } };

function useRun() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const run = (fn: () => Promise<Res>, ok: string, after?: () => void) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) {
        setError(r.error.message);
        return;
      }
      toast.success(ok);
      after?.();
      router.refresh();
    });
  };
  return { error, setError, pending, run };
}

type Dlg = null | 'dispatch' | 'complete' | 'cancel' | 'expenses';

export function TripActions({
  id,
  number,
  status,
  odometerStart,
  canWrite,
  showCost,
  expenses,
}: {
  id: string;
  number: string;
  status: TripStatus;
  odometerStart: number | null;
  canWrite: boolean;
  showCost: boolean;
  expenses: {
    category: string;
    description: string | null;
    liters: number | null;
    amount: number;
  }[];
}) {
  const { org } = useOrg();
  const { error, setError, pending, run } = useRun();
  const [dlg, setDlg] = React.useState<Dlg>(null);
  const [value, setValue] = React.useState('');
  const [lines, setLines] = React.useState<ExpenseLine[]>([]);
  const open = (d: Dlg) => {
    setError(null);
    setValue(d === 'dispatch' && odometerStart ? String(odometerStart) : '');
    if (d === 'expenses')
      setLines(
        expenses.length
          ? expenses.map((e) => ({
              ...newExpense(),
              category: e.category as TripExpenseCategory,
              description: e.description ?? '',
              liters: e.liters ? String(e.liters) : '',
              amount: String(e.amount),
            }))
          : [newExpense('fuel')],
      );
    setDlg(d);
  };
  const close = () => {
    setDlg(null);
  };

  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button
        variant="outline"
        onClick={() => {
          window.print();
        }}
      >
        <Printer /> Print trip sheet
      </Button>
      {canWrite && (status === 'planned' || status === 'dispatched') && (
        <Button variant="outline" asChild>
          <Link href={`/${org.slug}/logistics/trips/${id}/edit`}>
            <Pencil /> Edit
          </Link>
        </Button>
      )}
      {canWrite && showCost && status !== 'cancelled' && status !== 'planned' && (
        <Button
          variant="outline"
          onClick={() => {
            open('expenses');
          }}
        >
          <Receipt /> Expenses
        </Button>
      )}
      {canWrite && (status === 'planned' || status === 'dispatched') && (
        <Button
          variant="outline"
          onClick={() => {
            open('cancel');
          }}
        >
          <Ban /> Cancel trip
        </Button>
      )}
      {canWrite && status === 'planned' && (
        <Button
          onClick={() => {
            open('dispatch');
          }}
        >
          <Truck /> Dispatch
        </Button>
      )}
      {canWrite && status === 'dispatched' && (
        <Button
          onClick={() => {
            open('complete');
          }}
        >
          <CheckCircle2 /> Complete trip
        </Button>
      )}

      <Dialog
        open={dlg !== null}
        onOpenChange={(o) => {
          if (!o) close();
        }}
      >
        <DialogContent className={dlg === 'expenses' ? 'sm:max-w-3xl' : undefined}>
          <DialogHeader>
            <DialogTitle>
              {dlg === 'dispatch'
                ? `Dispatch ${number}?`
                : dlg === 'complete'
                  ? `Complete ${number}?`
                  : dlg === 'cancel'
                    ? `Cancel ${number}?`
                    : `Expenses of ${number}`}
            </DialogTitle>
            <DialogDescription>
              {dlg === 'dispatch'
                ? 'The vehicle leaves now. Invoices on the trip can no longer change.'
                : dlg === 'complete'
                  ? 'Invoices marked "not delivered" become free for another trip.'
                  : dlg === 'cancel'
                    ? 'All invoices are released so they can go on another trip.'
                    : 'Fuel, tolls, driver allowance and other costs of this trip.'}
            </DialogDescription>
          </DialogHeader>
          {(dlg === 'dispatch' || dlg === 'complete') && (
            <FormField
              id="trip-odo"
              label={dlg === 'dispatch' ? 'Odometer at start (km)' : 'Odometer at end (km)'}
              error={error ?? undefined}
            >
              <Input
                id="trip-odo"
                inputMode="decimal"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                }}
              />
            </FormField>
          )}
          {dlg === 'cancel' && (
            <FormField id="trip-reason" label="Reason" required error={error ?? undefined}>
              <Textarea
                id="trip-reason"
                rows={2}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                }}
              />
            </FormField>
          )}
          {dlg === 'expenses' && (
            <>
              <ExpensesEditor lines={lines} onChange={setLines} />
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={close}>
              Back
            </Button>
            <Button
              variant={dlg === 'cancel' ? 'destructive' : 'default'}
              disabled={pending || (dlg === 'cancel' && value.trim().length < 3)}
              onClick={() => {
                const v = value.trim();
                if (dlg === 'dispatch')
                  run(
                    () => dispatchTrip({ organizationId: org.id, id, odometerStart: v }),
                    'Trip dispatched',
                    close,
                  );
                else if (dlg === 'complete')
                  run(
                    () => completeTrip({ organizationId: org.id, id, odometerEnd: v }),
                    'Trip completed',
                    close,
                  );
                else if (dlg === 'cancel')
                  run(
                    () => cancelTrip({ organizationId: org.id, id, reason: v }),
                    'Trip cancelled',
                    close,
                  );
                else
                  run(
                    () =>
                      saveTripExpenses({
                        organizationId: org.id,
                        id,
                        expenses: expensePayload(lines),
                      }),
                    'Expenses saved',
                    close,
                  );
              }}
            >
              {dlg === 'dispatch'
                ? 'Dispatch'
                : dlg === 'complete'
                  ? 'Complete trip'
                  : dlg === 'cancel'
                    ? 'Cancel trip'
                    : 'Save expenses'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Delivered / not delivered buttons for one stop while the trip is on the road. */
export function DeliveryButtons({
  tripId,
  invoiceId,
  number,
}: {
  tripId: string;
  invoiceId: string;
  number: string;
}) {
  const { org } = useOrg();
  const { error, setError, pending, run } = useRun();
  const [mode, setMode] = React.useState<null | 'delivered' | 'failed'>(null);
  const [who, setWho] = React.useState('');
  const [note, setNote] = React.useState('');
  return (
    <span className="flex flex-wrap justify-end gap-1 print:hidden">
      <Button
        size="sm"
        variant="outline"
        aria-label={`Mark ${number} delivered`}
        onClick={() => {
          setError(null);
          setWho('');
          setNote('');
          setMode('delivered');
        }}
      >
        <CheckCircle2 /> Delivered
      </Button>
      <Button
        size="sm"
        variant="outline"
        aria-label={`Mark ${number} not delivered`}
        onClick={() => {
          setError(null);
          setWho('');
          setNote('');
          setMode('failed');
        }}
      >
        <X /> Not delivered
      </Button>
      <Dialog
        open={mode !== null}
        onOpenChange={(o) => {
          if (!o) setMode(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mode === 'delivered' ? `${number} delivered` : `${number} not delivered`}
            </DialogTitle>
            <DialogDescription>
              {mode === 'delivered'
                ? 'Who received the goods? (optional)'
                : 'Why could it not be delivered? The invoice can go on another trip.'}
            </DialogDescription>
          </DialogHeader>
          {mode === 'delivered' && (
            <FormField id="dl-who" label="Received by">
              <Input
                id="dl-who"
                value={who}
                onChange={(e) => {
                  setWho(e.target.value);
                }}
              />
            </FormField>
          )}
          <FormField
            id="dl-note"
            label={mode === 'failed' ? 'Reason' : 'Note'}
            required={mode === 'failed'}
            error={error ?? undefined}
          >
            <Input
              id="dl-note"
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
              }}
            />
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setMode(null);
              }}
            >
              Back
            </Button>
            <Button
              disabled={pending || (mode === 'failed' && !note.trim())}
              onClick={() => {
                if (!mode) return;
                run(
                  () =>
                    recordDelivery({
                      organizationId: org.id,
                      tripId,
                      invoiceId,
                      status: mode,
                      receivedBy: who,
                      note,
                    }),
                  'Saved',
                  () => {
                    setMode(null);
                  },
                );
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </span>
  );
}
