import type { Metadata } from 'next';
import Link from 'next/link';
import { Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/shared/page-header';
import { ClearRecordsCard } from '@/features/owner-delete/clear-records-card';
import { OrgSettingsForm } from '@/features/organizations/components/org-settings-form';
import { getOrganization, getSignedAssetUrl } from '@/features/organizations/queries';
import { requireOrg } from '@/lib/auth';

export const metadata: Metadata = { title: 'Organization settings' };

type Address = Record<string, string | undefined>;

export default async function OrgSettingsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const { org } = await requireOrg(orgSlug);
  const row = await getOrganization(org.id);
  const logoUrl = await getSignedAssetUrl(row.logo_path);
  const address = row.address as Address;

  return (
    <>
      <PageHeader
        title="Organization"
        description="Profile, registration numbers and preferences."
        actions={
          <Button asChild variant="outline">
            <Link href={`/${org.slug}/settings/members`}>
              <Users /> Users & roles
            </Link>
          </Button>
        }
      />
      <div className="max-w-3xl">
        <OrgSettingsForm
          organizationId={row.id}
          logoUrl={logoUrl}
          defaults={{
            name: row.name,
            legalName: row.legal_name ?? '',
            ntn: row.ntn ?? '',
            strn: row.strn ?? '',
            address: {
              line1: address.line1 ?? '',
              line2: address.line2 ?? '',
              city: address.city ?? '',
              province: address.province ?? '',
              postalCode: address.postalCode ?? '',
              country: address.country ?? 'PK',
              phone: address.phone ?? '',
              email: address.email ?? '',
            },
            currencyCode: row.currency_code,
            locale: row.locale,
            timezone: row.timezone,
            fiscalYearStartMonth: row.fiscal_year_start_month,
            invoicePrefix: row.invoice_prefix,
          }}
        />
        <ClearRecordsCard />
      </div>
    </>
  );
}
