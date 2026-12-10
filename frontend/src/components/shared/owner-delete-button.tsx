'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { canDeleteEntries, type DeletableKind } from '@erp/shared';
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
import { useOrg } from '@/components/shared/org-context';
import { deleteRecord } from '@/features/owner-delete/actions';

const EFFECTS: Record<DeletableKind, string> = {
  invoice:
    'Its stock is put back, payments against it become unallocated advances, and any credit or debit notes on it are deleted too. A credit or debit note gives back what it took off its invoice.',
  payment: 'The invoices it settled become unpaid again.',
  production:
    'The materials it used go back into stock and the finished goods it made are removed from stock.',
  trip: 'The trip, its stops and its expenses are removed. The invoices themselves are not changed.',
  stock_movement: 'Stock and the average cost are recalculated without it.',
  product: 'Only possible while the product has no stock entries, invoices or recipes.',
  party: 'Only possible while no invoices or payments use it.',
  vehicle: 'Only possible while no trips use it.',
  recipe: 'Only possible while no production orders use it.',
  warehouse: 'Only possible while it holds no stock entries or documents.',
};

/**
 * Owner-only "Delete" for any entry, posted documents included. Renders nothing for
 * other roles. After deleting, goes to `redirectTo` (relative to the organization) or
 * refreshes the current page.
 */
export function OwnerDeleteButton({
  kind,
  id,
  label,
  redirectTo,
  compact = false,
}: {
  kind: DeletableKind;
  id: string;
  /** Shown in the dialog, e.g. "SI-2026-000012". */
  label: string;
  redirectTo?: string;
  /** Icon-only button, for table rows. */
  compact?: boolean;
}) {
  const { org } = useOrg();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();

  if (!canDeleteEntries(org.role)) return null;

  return (
    <>
      {compact ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Delete ${label}`}
          title={`Delete ${label}`}
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
        >
          <Trash2 className="size-4 text-destructive" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="text-destructive"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
        >
          <Trash2 aria-hidden /> Delete
        </Button>
      )}
      <AlertDialog
        open={open}
        onOpenChange={(o) => {
          if (!pending) setOpen(o);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {label} permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              {EFFECTS[kind]} This cannot be undone. The deletion is recorded in the activity log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                start(async () => {
                  const res = await deleteRecord({ organizationId: org.id, kind, id });
                  if (!res.ok) {
                    setError(res.error.message);
                    return;
                  }
                  setOpen(false);
                  toast.success(`${label} deleted`);
                  if (redirectTo) router.push(`/${org.slug}/${redirectTo}`);
                  else router.refresh();
                });
              }}
            >
              {pending ? 'Deleting…' : 'Delete permanently'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
