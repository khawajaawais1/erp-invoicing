'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Eraser } from 'lucide-react';
import { toast } from 'sonner';
import { canDeleteEntries } from '@erp/shared';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useOrg } from '@/components/shared/org-context';
import { resetOrganizationData } from './actions';

/** Owner-only "danger zone": clear every record of the organization. */
export function ClearRecordsCard() {
  const { org } = useOrg();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [includeMaster, setIncludeMaster] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  if (!canDeleteEntries(org.role)) return null;

  const matches = name.trim().toLowerCase() === org.name.trim().toLowerCase();

  return (
    <Card className="mt-8 border-destructive/50">
      <CardHeader>
        <CardTitle className="text-destructive">Clear all records</CardTitle>
        <CardDescription>
          A fresh start, for example after testing. Removes every invoice, quotation, credit and
          debit note, payment, stock entry (opening stock included), production order, delivery trip
          and closed month. Document numbers start again from 000001. Your settings, users,
          warehouses, units, categories, brands, HS codes and tax rates are kept.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button
          variant="outline"
          className="text-destructive"
          onClick={() => {
            setName('');
            setIncludeMaster(false);
            setError(null);
            setOpen(true);
          }}
        >
          <Eraser aria-hidden /> Clear all records…
        </Button>
      </CardContent>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!pending) setOpen(o);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear all records of {org.name}?</DialogTitle>
            <DialogDescription>
              This cannot be undone. Download any reports you want to keep first.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4"
                checked={includeMaster}
                onChange={(e) => {
                  setIncludeMaster(e.target.checked);
                }}
              />
              <span>
                Also delete products, customers, suppliers, recipes and vehicles
                <span className="block text-muted-foreground">
                  Leave this off to keep them and start again with zero stock.
                </span>
              </span>
            </label>
            <div className="grid gap-2">
              <Label htmlFor="confirm-org-name">
                Type <span className="font-semibold">{org.name}</span> to confirm
              </Label>
              <Input
                id="confirm-org-name"
                autoComplete="off"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setOpen(false);
              }}
            >
              Keep everything
            </Button>
            <Button
              variant="destructive"
              disabled={!matches || pending}
              onClick={() => {
                setError(null);
                start(async () => {
                  const res = await resetOrganizationData({
                    organizationId: org.id,
                    confirmName: name,
                    includeMaster,
                  });
                  if (!res.ok) {
                    setError(res.error.message);
                    return;
                  }
                  setOpen(false);
                  toast.success(`All records of ${org.name} cleared`);
                  router.push(`/${org.slug}`);
                  router.refresh();
                });
              }}
            >
              {pending ? 'Clearing…' : 'Clear all records'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
