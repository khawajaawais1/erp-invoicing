import { AppShell } from '@/components/shared/app-shell';
import { OrgProvider } from '@/components/shared/org-context';
import { getSignedAssetUrl } from '@/features/organizations/queries';
import { getMyOrganizations, isPlatformAdmin, requireOrg } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

/**
 * Every /[orgSlug]/… page renders inside this layout. requireOrg() 404s for non-members,
 * so a guessed slug never reveals that another tenant exists.
 */
export default async function OrgLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireOrg(orgSlug);
  const supabase = await createClient();
  const [orgs, admin, logoUrl, profile] = await Promise.all([
    getMyOrganizations(),
    isPlatformAdmin(),
    getSignedAssetUrl(ctx.org.logo_path),
    supabase.from('profiles').select('full_name').eq('id', ctx.userId).maybeSingle(),
  ]);

  return (
    <OrgProvider
      value={{
        org: {
          id: ctx.org.id,
          name: ctx.org.name,
          slug: ctx.org.slug,
          logoUrl,
          role: ctx.role,
          currencyCode: ctx.org.currency_code,
          locale: ctx.org.locale,
          timezone: ctx.org.timezone,
        },
        user: {
          id: ctx.userId,
          email: ctx.email,
          fullName: profile.data?.full_name ?? null,
          isPlatformAdmin: admin,
        },
        orgs: orgs
          .filter((o) => o.org_status === 'active' && o.member_status === 'active')
          .map((o) => ({ id: o.id, name: o.name, slug: o.slug, role: o.role })),
      }}
    >
      <AppShell>{children}</AppShell>
    </OrgProvider>
  );
}
