import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CreateTenantForm } from '@/features/admin/components/create-tenant';
import { PlansEditor } from '@/features/admin/components/plans-editor';
import { TenantsTable, type Tenant } from '@/features/admin/components/tenants-table';
import { isPlatformAdmin, requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Platform admin' };

/** Super-admin panel: tenants with usage vs plan limits, suspend/reactivate, plans, create tenant. */
export default async function AdminPage() {
  await requireUser();
  if (!(await isPlatformAdmin())) notFound();
  const supabase = await createClient();
  const [tenants, plans] = await Promise.all([
    supabase.rpc('admin_tenants'),
    supabase.rpc('admin_list_plans'),
  ]);
  if (tenants.error) throw new Error(tenants.error.message);
  if (plans.error) throw new Error(plans.error.message);
  const list = tenants.data as Tenant[];
  const active = list.filter((t) => t.status === 'active').length;
  return (
    <div className="mx-auto grid max-w-7xl gap-6 p-4 sm:p-6">
      <div>
        <Link
          href="/"
          className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back to the app
        </Link>
        <h1 className="text-2xl font-semibold">Platform admin</h1>
        <p className="text-sm text-muted-foreground">
          {list.length} organizations · {active} active · {list.length - active} suspended. Every
          action here is recorded in the audit log.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Organizations</CardTitle>
          <CardDescription>
            Usage against each plan&apos;s limits. Bars turn amber at 80% and red at the limit.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 sm:px-6">
          <TenantsTable
            tenants={list}
            plans={plans.data.map((p) => ({ id: p.id, name: p.name }))}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Create an organization</CardTitle>
          <CardDescription>
            For a customer who already has an account. They become its owner and can invite their
            team.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateTenantForm plans={plans.data} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Plans</CardTitle>
          <CardDescription>
            Limits are enforced by the database when users are added, products created and invoices
            posted.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 sm:px-6">
          <PlansEditor plans={plans.data} />
        </CardContent>
      </Card>
    </div>
  );
}
