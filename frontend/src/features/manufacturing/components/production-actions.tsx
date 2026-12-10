'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Pencil, Power, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ProductionStatus } from '@erp/shared';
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
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import { useOrg } from '@/components/shared/org-context';
import { OwnerDeleteButton } from '@/components/shared/owner-delete-button';
import {
  completeProduction,
  deleteProductionDraft,
  reverseProduction,
  setRecipeActive,
} from '../actions';

type Dlg = null | 'complete' | 'delete' | 'reverse';
type Res = { ok: true; data: unknown } | { ok: false; error: { message: string } };

function useRunner() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const run = (fn: () => Promise<Res>, onOk: (data: unknown) => void) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) {
        setError(r.error.message);
        return;
      }
      onOk(r.data);
      router.refresh();
    });
  };
  return { error, setError, pending, run, router };
}

export function ProductionActions({
  id,
  number,
  status,
}: {
  id: string;
  number: string | null;
  status: ProductionStatus;
}) {
  const { org } = useOrg();
  const { error, setError, pending, run, router } = useRunner();
  const [dlg, setDlg] = React.useState<Dlg>(null);
  const [reason, setReason] = React.useState('');
  const open = (d: Dlg) => {
    setError(null);
    setReason('');
    setDlg(d);
  };

  const ownerDelete = status !== 'draft' && (
    <OwnerDeleteButton
      kind="production"
      id={id}
      label={number ?? 'this production order'}
      redirectTo="manufacturing"
    />
  );
  if (status === 'reversed') return <div className="flex flex-wrap gap-2">{ownerDelete}</div>;
  return (
    <div className="flex flex-wrap gap-2">
      {status === 'draft' ? (
        <>
          <Button variant="outline" asChild>
            <Link href={`/${org.slug}/manufacturing/${id}/edit`}>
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
              open('complete');
            }}
          >
            <CheckCircle2 /> Complete
          </Button>
        </>
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            open('reverse');
          }}
        >
          <Undo2 /> Reverse
        </Button>
      )}
      {ownerDelete}

      <AlertDialog
        open={dlg === 'complete' || dlg === 'delete'}
        onOpenChange={(o) => {
          if (!o) setDlg(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dlg === 'complete' ? 'Complete this production?' : 'Delete this draft?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dlg === 'complete'
                ? 'The materials are taken out of stock and the finished product is added at its production cost. The order gets a number and can then only be reversed.'
                : 'The draft is removed. Nothing has moved in stock.'}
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
                if (dlg === 'complete') {
                  run(
                    () => completeProduction({ organizationId: org.id, id }),
                    (d) => {
                      setDlg(null);
                      toast.success(
                        `Production ${(d as { number?: string }).number ?? ''} completed`,
                      );
                    },
                  );
                } else {
                  run(
                    () => deleteProductionDraft({ organizationId: org.id, id }),
                    () => {
                      setDlg(null);
                      toast.success('Draft deleted');
                      router.push(`/${org.slug}/manufacturing`);
                    },
                  );
                }
              }}
            >
              {dlg === 'complete' ? 'Complete' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={dlg === 'reverse'}
        onOpenChange={(o) => {
          if (!o) setDlg(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reverse {number}?</DialogTitle>
            <DialogDescription>
              The finished product is taken back out of stock and the materials are put back, at the
              same costs. The reversal is dated today. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <FormField id="rev-reason" label="Reason" required error={error ?? undefined}>
            <Textarea
              id="rev-reason"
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
                  () => reverseProduction({ organizationId: org.id, id, reason }),
                  () => {
                    setDlg(null);
                    toast.success('Production reversed');
                  },
                );
              }}
            >
              Reverse production
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function RecipeActiveToggle({ id, active }: { id: string; active: boolean }) {
  const { org } = useOrg();
  const { error, pending, run } = useRunner();
  return (
    <div className="grid gap-1">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => {
          run(
            () => setRecipeActive({ organizationId: org.id, id, active: !active }),
            () => {
              toast.success(active ? 'Recipe deactivated' : 'Recipe is now the active version');
            },
          );
        }}
      >
        <Power /> {active ? 'Deactivate' : 'Make active'}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
