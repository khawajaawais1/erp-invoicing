import 'server-only';
import { createClient } from '@/lib/supabase/server';

/** Members with names/emails (security-definer RPC scoped to the caller's org). */
export async function listMembers(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('org_member_directory', { p_org_id: organizationId });
  if (error) throw new Error(error.message);
  return data;
}

/** Pending invitations (RLS: owner/admin only; others get an empty list). */
export async function listPendingInvitations(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('invitations')
    .select('id, email, role, expires_at, created_at')
    .eq('organization_id', organizationId)
    .is('accepted_at', null)
    .is('revoked_at', null)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function getInvitationPreview(token: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc('get_invitation_preview', { p_token: token }).maybeSingle();
  return data;
}
