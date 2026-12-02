import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, CircleAlert } from 'lucide-react';
import { can } from '@erp/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/page-header';
import { EinvoiceSettingsForm } from '@/features/einvoice/settings-form';
import { requireOrg } from '@/lib/auth';
import { hasServiceRole } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'FBR e-invoicing' };

export default async function FbrSettingsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const { org, role } = await requireOrg(orgSlug);
  if (!can(role, 'settings.manage')) notFound();
  const supabase = await createClient();
  const [settings, tokens, orgRow, missingHs] = await Promise.all([
    supabase.from('einvoice_settings').select('*').eq('organization_id', org.id).maybeSingle(),
    supabase.rpc('einvoice_token_status', { p_org_id: org.id }),
    supabase.from('organizations').select('ntn, address').eq('id', org.id).single(),
    supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', org.id)
      .is('archived_at', null)
      .is('hs_code_id', null),
  ]);
  const addr = (orgRow.data?.address ?? {}) as { province?: string; line1?: string; city?: string };
  const checks = [
    { ok: !!orgRow.data?.ntn, label: 'Organization NTN is set', href: `/${org.slug}/settings` },
    { ok: !!addr.province, label: 'Organization province is set', href: `/${org.slug}/settings` },
    {
      ok: !!(addr.line1 || addr.city),
      label: 'Organization address is set',
      href: `/${org.slug}/settings`,
    },
    {
      ok: (missingHs.count ?? 0) === 0,
      label: `Every product has an HS code${missingHs.count ? ` (${String(missingHs.count)} missing)` : ''}`,
      href: `/${org.slug}/products`,
    },
    { ok: hasServiceRole(), label: 'Server has SUPABASE_SERVICE_ROLE_KEY', href: null },
  ];
  const tokenMap = Object.fromEntries(
    (tokens.data ?? []).map((t) => [t.environment, t.token_hint]),
  );
  return (
    <>
      <PageHeader
        title="FBR e-invoicing"
        description="Report sales invoices to FBR's Digital Invoicing system (PRAL) and print the FBR invoice number and QR code."
      />
      <div className="grid max-w-4xl gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Readiness</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            {checks.map((c) => (
              <div key={c.label} className="flex items-center gap-2">
                {c.ok ? (
                  <CheckCircle2 className="size-4 text-success" />
                ) : (
                  <CircleAlert className="size-4 text-warning" />
                )}
                {c.href && !c.ok ? (
                  <Link className="text-primary hover:underline" href={c.href}>
                    {c.label}
                  </Link>
                ) : (
                  <span>{c.label}</span>
                )}
              </div>
            ))}
            <p className="mt-2 text-muted-foreground">
              Customers also need a province, and registered customers an NTN. Credit notes are
              reported as FBR &ldquo;Debit Notes&rdquo; against the original invoice, which must be
              accepted first.
            </p>
          </CardContent>
        </Card>
        <EinvoiceSettingsForm
          initial={{
            enabled: settings.data?.enabled ?? false,
            environment: (settings.data?.environment ?? 'sandbox') as 'sandbox' | 'production',
            defaultScenario: settings.data?.default_scenario ?? 'SN001',
          }}
          tokens={tokenMap}
        />
      </div>
    </>
  );
}
