'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adminSavePlan } from '../actions';

export interface Plan {
  id: string;
  code: string;
  name: string;
  max_users: number;
  max_products: number;
  max_invoices_per_month: number;
  max_storage_mb: number;
  is_default: boolean;
}

type Draft = {
  id?: string;
  code: string;
  name: string;
  maxUsers: string;
  maxProducts: string;
  maxInvoicesPerMonth: string;
  maxStorageMb: string;
  isDefault: boolean;
};
const toDraft = (p: Plan): Draft => ({
  id: p.id,
  code: p.code,
  name: p.name,
  maxUsers: String(p.max_users),
  maxProducts: String(p.max_products),
  maxInvoicesPerMonth: String(p.max_invoices_per_month),
  maxStorageMb: String(p.max_storage_mb),
  isDefault: p.is_default,
});

export function PlansEditor({ plans }: { plans: Plan[] }) {
  const router = useRouter();
  const [rows, setRows] = React.useState<Draft[]>(plans.map(toDraft));
  const [pending, start] = React.useTransition();
  React.useEffect(() => {
    setRows(plans.map(toDraft));
  }, [plans]);

  const set = (i: number, patch: Partial<Draft>) => {
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  };
  const save = (d: Draft) => {
    start(async () => {
      const r = await adminSavePlan({ ...d, ...(d.id ? { id: d.id } : {}) });
      if (!r.ok) {
        toast.error(
          r.error.fieldErrors
            ? (Object.values(r.error.fieldErrors).flat()[0] ?? r.error.message)
            : r.error.message,
        );
        return;
      }
      toast.success(`Plan ${d.name} saved`);
      router.refresh();
    });
  };
  const num = (i: number, k: keyof Draft, label: string, d: Draft) => (
    <Input
      aria-label={`${d.name || 'New plan'} ${label}`}
      inputMode="numeric"
      className="w-28 text-right"
      value={String(d[k])}
      onChange={(e) => {
        set(i, { [k]: e.target.value });
      }}
    />
  );

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[56rem] text-sm" aria-label="Plans">
        <thead>
          <tr className="border-b bg-muted/40 text-left text-muted-foreground">
            <th className="px-3 py-2 font-medium">Code</th>
            <th className="px-3 py-2 font-medium">Name</th>
            <th className="px-3 py-2 text-right font-medium">Users</th>
            <th className="px-3 py-2 text-right font-medium">Products</th>
            <th className="px-3 py-2 text-right font-medium">Invoices / month</th>
            <th className="px-3 py-2 text-right font-medium">Storage MB</th>
            <th className="px-3 py-2 font-medium">Default</th>
            <th className="px-3 py-2">
              <span className="sr-only">Save</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d, i) => (
            <tr key={d.id ?? `new-${String(i)}`} className="border-b last:border-0">
              <td className="px-3 py-2">
                <Input
                  aria-label="Plan code"
                  className="w-28 font-mono"
                  value={d.code}
                  onChange={(e) => {
                    set(i, { code: e.target.value });
                  }}
                />
              </td>
              <td className="px-3 py-2">
                <Input
                  aria-label="Plan name"
                  className="w-36"
                  value={d.name}
                  onChange={(e) => {
                    set(i, { name: e.target.value });
                  }}
                />
              </td>
              <td className="px-3 py-2">{num(i, 'maxUsers', 'users', d)}</td>
              <td className="px-3 py-2">{num(i, 'maxProducts', 'products', d)}</td>
              <td className="px-3 py-2">
                {num(i, 'maxInvoicesPerMonth', 'invoices per month', d)}
              </td>
              <td className="px-3 py-2">{num(i, 'maxStorageMb', 'storage', d)}</td>
              <td className="px-3 py-2">
                <input
                  type="radio"
                  name="default-plan"
                  aria-label={`${d.name} is the default plan`}
                  className="size-4 accent-primary"
                  checked={d.isDefault}
                  onChange={() => {
                    setRows((r) => r.map((x, j) => ({ ...x, isDefault: j === i })));
                  }}
                />
              </td>
              <td className="px-3 py-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => {
                    save(d);
                  }}
                >
                  Save
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-t p-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setRows((r) => [
              ...r,
              {
                code: '',
                name: '',
                maxUsers: '5',
                maxProducts: '1000',
                maxInvoicesPerMonth: '1000',
                maxStorageMb: '500',
                isDefault: false,
              },
            ]);
          }}
        >
          <Plus /> Add plan
        </Button>
      </div>
    </div>
  );
}
