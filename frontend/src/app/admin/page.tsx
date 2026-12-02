import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { isPlatformAdmin, requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Platform admin' };

/** Super-admin panel (tenants, usage, plan limits) ships in Phase 7. Gated now. */
export default async function AdminPage() {
  await requireUser();
  if (!(await isPlatformAdmin())) notFound();
  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-6 text-2xl font-semibold">Platform admin</h1>
      <EmptyState
        icon={ShieldCheck}
        title="Tenant management arrives in Phase 7"
        description="Create and suspend tenants, view usage and set plan limits. Access is already restricted to platform admins."
      />
    </div>
  );
}
