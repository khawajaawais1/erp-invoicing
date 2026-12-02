import 'server-only';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import type { OrgRole } from '@erp/shared';
import { createClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';

export type MyOrganization = Database['public']['Functions']['my_organizations']['Returns'][number];

export interface OrgContext {
  userId: string;
  email: string;
  org: MyOrganization;
  role: OrgRole;
}

/** Current user (JWT revalidated with Supabase Auth), memoised per request. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user;
});

/** Redirects to /login when there is no session. */
export async function requireUser() {
  const user = await getUser();
  if (!user) redirect('/login');
  return user;
}

/** All orgs the current user belongs to (including suspended, for messaging). */
export const getMyOrganizations = cache(async (): Promise<MyOrganization[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('my_organizations');
  if (error) throw new Error(error.message);
  return data;
});

/** True when the current user is a platform super-admin. */
export const isPlatformAdmin = cache(async (): Promise<boolean> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc('is_platform_admin');
  return data === true;
});

/**
 * Resolve the org for a `/[orgSlug]/…` route and the user's role in it.
 * 404s when the user is not a member (never reveals whether the org exists).
 */
export const requireOrg = cache(async (slug: string): Promise<OrgContext> => {
  const user = await requireUser();
  const orgs = await getMyOrganizations();
  const org = orgs.find((o) => o.slug === slug.toLowerCase());
  if (!org) notFound();
  if (org.org_status === 'suspended') redirect(`/suspended?org=${encodeURIComponent(org.slug)}`);
  if (org.member_status !== 'active') notFound();
  return { userId: user.id, email: user.email ?? '', org, role: org.role };
});

/** Where to send a signed-in user who opened "/": last active org, first org, or onboarding. */
export async function resolveHomePath(): Promise<string> {
  await requireUser();
  const supabase = await createClient();
  const orgs = (await getMyOrganizations()).filter(
    (o) => o.org_status === 'active' && o.member_status === 'active',
  );
  if (orgs.length === 0) return '/onboarding';
  const { data: profile } = await supabase
    .from('profiles')
    .select('last_active_org_id')
    .maybeSingle();
  const last = orgs.find((o) => o.id === profile?.last_active_org_id);
  return `/${(last ?? orgs[0])?.slug ?? ''}`;
}
