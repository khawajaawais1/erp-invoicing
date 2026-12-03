import type { Metadata } from 'next';
import { can } from '@erp/shared';
import { PageHeader } from '@/components/shared/page-header';
import { DocumentSettingsForm } from '@/features/organizations/components/document-settings-form';
import { documentSettings } from '@/features/organizations/document-settings';
import { requireOrg } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Document settings' };

export default async function DocumentSettingsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const { org, role } = await requireOrg(orgSlug);
  const supabase = await createClient();
  const { data } = await supabase
    .from('organizations')
    .select('settings')
    .eq('id', org.id)
    .single();
  return (
    <>
      <PageHeader
        title="Document settings"
        description="Terms, notes, bank details and footer for your invoices and quotations."
      />
      <DocumentSettingsForm
        initial={documentSettings(data?.settings)}
        canEdit={can(role, 'settings.manage')}
      />
    </>
  );
}
