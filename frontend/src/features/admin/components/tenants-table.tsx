'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { NativeSelect } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';
import { adminSetOrgPlan, adminSetOrgStatus } from '../actions';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  created_at: string;
  plan_id: string;
  owner_email: string | null;
  members: number;
  max_users: number;
  products: number;
  max_products: number;
  invoices_this_month: number;
  max_invoices_per_month: number;
  storage_mb: number;
  max_storage_mb: number;
  last_activity: string | null;
}

function Usage({ used, max, label }: { used: number; max: number; label: string }) {
  const pct = Math.min(100, (used / Math.max(max, 1)) * 100);
  const tone = pct >= 100 ? 'bg-destructive' : pct >= 80 ? 'bg-warning' : 'bg-primary';
  return (
    <div className="min-w-24" title={`${label}: ${String(used)} of ${String(max)}`}>
      <div className="text-xs tabular-nums">
        {used.toLocaleString()}{' '}
        <span className="text-muted-foreground">/ {max.toLocaleString()}</span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
        <div
          className={cn('h-1.5 rounded-full', tone)}
          style={{ width: `${String(Math.max(pct, 2))}%` }}
        />
      </div>
    </div>
  );
}

export function TenantsTable({
  tenants,
  plans,
}: {
  tenants: Tenant[];
  plans: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [confirm, setConfirm] = React.useState<Tenant | null>(null);
  const [pending, start] = React.useTransition();
  const dateFmt = new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium' });

  const changePlan = (t: Tenant, planId: string) => {
    start(async () => {
      const r = await adminSetOrgPlan({ organizationId: t.id, planId });
      if (!r.ok) {
        toast.error(r.error.message);
        return;
      }
      toast.success(`${t.name}: plan changed`);
      router.refresh();
    });
  };

  return (
    <>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[64rem] text-sm" aria-label="Tenants">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-muted-foreground">
              <th className="px-3 py-2 font-medium">Organization</th>
              <th className="px-3 py-2 font-medium">Plan</th>
              <th className="px-3 py-2 font-medium">Users</th>
              <th className="px-3 py-2 font-medium">Products</th>
              <th className="px-3 py-2 font-medium">Invoices this month</th>
              <th className="px-3 py-2 font-medium">Storage (MB)</th>
              <th className="px-3 py-2 font-medium">Last activity</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {tenants.map((t) => (
              <tr key={t.id} className="border-b align-top last:border-0">
                <td className="px-3 py-2">
                  <div className="font-medium">{t.name}</div>
                  <div className="font-mono text-xs text-muted-foreground">/{t.slug}</div>
                  <div className="text-xs text-muted-foreground">
                    {t.owner_email ?? 'no owner'} · since {dateFmt.format(new Date(t.created_at))}
                  </div>
                </td>
                <td className="px-3 py-2">
                  <NativeSelect
                    aria-label={`Plan for ${t.name}`}
                    value={t.plan_id}
                    disabled={pending}
                    onChange={(e) => {
                      changePlan(t, e.target.value);
                    }}
                    className="w-36"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </NativeSelect>
                </td>
                <td className="px-3 py-2">
                  <Usage used={t.members} max={t.max_users} label="Users" />
                </td>
                <td className="px-3 py-2">
                  <Usage used={t.products} max={t.max_products} label="Products" />
                </td>
                <td className="px-3 py-2">
                  <Usage
                    used={t.invoices_this_month}
                    max={t.max_invoices_per_month}
                    label="Invoices"
                  />
                </td>
                <td className="px-3 py-2">
                  <Usage used={t.storage_mb} max={t.max_storage_mb} label="Storage" />
                </td>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {t.last_activity ? dateFmt.format(new Date(t.last_activity)) : '—'}
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-col items-start gap-1">
                    <Badge variant={t.status === 'active' ? 'success' : 'destructive'}>
                      {t.status === 'active' ? 'Active' : 'Suspended'}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => {
                        setConfirm(t);
                      }}
                    >
                      {t.status === 'active' ? 'Suspend' : 'Reactivate'}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <AlertDialog
        open={!!confirm}
        onOpenChange={(o) => {
          if (!o) setConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.status === 'active'
                ? `Suspend ${confirm.name}?`
                : `Reactivate ${confirm?.name ?? ''}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.status === 'active'
                ? 'Its members are signed out of this organization and see a "suspended" page. No data is deleted; you can reactivate it at any time.'
                : 'Its members can use the organization again straight away.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const t = confirm;
                if (!t) return;
                start(async () => {
                  const r = await adminSetOrgStatus({
                    organizationId: t.id,
                    status: t.status === 'active' ? 'suspended' : 'active',
                  });
                  if (!r.ok) {
                    toast.error(r.error.message);
                    return;
                  }
                  toast.success(
                    t.status === 'active' ? `${t.name} suspended` : `${t.name} reactivated`,
                  );
                  router.refresh();
                });
              }}
            >
              {confirm?.status === 'active' ? 'Suspend' : 'Reactivate'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
