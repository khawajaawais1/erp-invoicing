import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/page-header';
import { activeLookups, getLookups } from '@/features/master-data/queries';
import { TaxCalculator } from '@/features/tax/components/tax-calculator';
import { TaxView } from '@/features/tax/components/tax-view';
import { getTaxSetup } from '@/features/tax/queries';
import { requireOrg } from '@/lib/auth';

export const metadata: Metadata = { title: 'Tax rules' };

export default async function TaxPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { org } = await requireOrg(orgSlug);
  const [setup, lookups] = await Promise.all([getTaxSetup(org.id), getLookups(org.id)]);
  const active = activeLookups(lookups);
  return (
    <>
      <PageHeader
        title="Tax rules"
        description="Sales tax, further tax, levies and withholding. Rates are dated: changing a rate never alters earlier invoices."
      />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_24rem]">
        <TaxView
          types={setup.types}
          rules={setup.rules}
          lookups={{ units: active.units, hsCodes: active.hsCodes }}
        />
        <div className="xl:sticky xl:top-20">
          <TaxCalculator />
        </div>
      </div>
    </>
  );
}
