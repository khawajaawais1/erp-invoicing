'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Lock, LockOpen } from 'lucide-react';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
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
import { closePeriod, reopenPeriod } from '../actions';

export function PeriodActions({
  month,
  label,
  status,
  canClose,
  drafts,
}: {
  month: string;
  label: string;
  status: 'open' | 'closed';
  canClose: boolean;
  drafts: number;
}) {
  const { org } = useOrg();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const closing = status === 'open';
  if (closing && !canClose) return null;

  const submit = () => {
    setError(null);
    start(async () => {
      const r = closing
        ? await closePeriod({ organizationId: org.id, month, notes: text })
        : await reopenPeriod({ organizationId: org.id, month, reason: text });
      if (!r.ok) {
        setError(r.error.fieldErrors?.reason?.[0] ?? r.error.message);
        return;
      }
      toast.success(closing ? `${label} closed` : `${label} reopened`);
      setOpen(false);
      setText('');
      router.refresh();
    });
  };

  return (
    <>
      <Button
        variant={closing ? 'outline' : 'ghost'}
        size="sm"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {closing ? <Lock /> : <LockOpen />} {closing ? 'Close' : 'Reopen'}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{closing ? `Close ${label}?` : `Reopen ${label}?`}</DialogTitle>
            <DialogDescription>
              {closing
                ? 'Nothing dated in this month can then be posted, received, paid, voided or moved in stock. Its figures are saved as they are now. You can reopen it later.'
                : 'Documents dated in this month can be posted and changed again. The reason is kept in the activity log.'}
            </DialogDescription>
          </DialogHeader>
          {closing && drafts > 0 && (
            <Alert>
              {drafts} draft {drafts === 1 ? 'document is' : 'documents are'} dated in {label}. They
              stay drafts and can only be posted after changing their date or reopening the month.
            </Alert>
          )}
          <FormField
            id="period-text"
            label={closing ? 'Notes (optional)' : 'Reason'}
            required={!closing}
            error={error ?? undefined}
          >
            <Textarea
              id="period-text"
              rows={2}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
              }}
              placeholder={closing ? 'e.g. Sales tax return filed' : 'e.g. Late supplier invoice'}
            />
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              variant={closing ? 'default' : 'destructive'}
              disabled={pending || (!closing && text.trim().length < 3)}
              onClick={submit}
            >
              {closing ? 'Close month' : 'Reopen month'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
