import type { Metadata } from 'next';
import Link from 'next/link';
import {
  AlertTriangle,
  BarChart3,
  Banknote,
  Package,
  Percent,
  ReceiptText,
  Rocket,
} from 'lucide-react';
import { ROLE_LABELS } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { requireOrg } from '@/lib/auth';

export const metadata: Metadata = { title: 'Dashboard' };

const KPIS = [
  { label: "Today's sales", icon: ReceiptText },
  { label: 'Sales this month', icon: BarChart3 },
  { label: 'Tax payable (month)', icon: Percent },
  { label: 'Low-stock items', icon: AlertTriangle },
  { label: 'Receivables', icon: Banknote },
];

/** Dashboard shell. KPIs and charts are wired to SQL views in Phase 6. */
export default async function DashboardPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { org, role } = await requireOrg(orgSlug);

  return (
    <>
      <PageHeader title={org.name} description={`Signed in as ${ROLE_LABELS[role]}`} />
      <section
        aria-label="Key figures"
        className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5"
      >
        {KPIS.map(({ label, icon: Icon }) => (
          <Card key={label} className="gap-2 py-4">
            <CardHeader className="flex flex-row items-center justify-between px-4">
              <CardDescription>{label}</CardDescription>
              <Icon className="size-4 text-muted-foreground" aria-hidden />
            </CardHeader>
            <CardContent className="px-4">
              <p className="text-2xl font-semibold tabular-nums">—</p>
            </CardContent>
          </Card>
        ))}
      </section>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Getting started</CardTitle>
            <CardDescription>
              Your workspace is ready. Next steps unlock as modules ship.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 text-sm">
              <li className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <span>Complete your organization profile and logo</span>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/${org.slug}/settings`}>Open settings</Link>
                </Button>
              </li>
              <li className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <span>Invite your team and assign roles</span>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/${org.slug}/settings/members`}>Invite</Link>
                </Button>
              </li>
              <li className="flex items-center justify-between gap-3 rounded-lg border p-3 text-muted-foreground">
                <span>Add products, HS codes and customers</span>
                <span className="text-xs">Phase 2</span>
              </li>
            </ol>
          </CardContent>
        </Card>
        <EmptyState
          icon={Package}
          title="No invoices yet"
          description="Recent invoices and low-stock alerts will appear here."
        />
      </div>
      <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        <Rocket className="size-3.5" aria-hidden /> Charts and live KPIs arrive with the reports
        module.
      </p>
    </>
  );
}
