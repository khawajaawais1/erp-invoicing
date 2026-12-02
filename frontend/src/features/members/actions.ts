'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { appError, assignableRoles } from '@erp/shared';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { ActionError, authedAction, orgAction, unwrap } from '@/lib/safe-action';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  acceptInvitationSchema,
  changeMemberRoleSchema,
  invitationIdSchema,
  inviteMemberSchema,
  memberIdSchema,
} from './schemas';

function inviteLink(token: string) {
  return `${env.NEXT_PUBLIC_SITE_URL}/accept-invite?token=${token}`;
}

/**
 * Invite a member. The raw token exists only in this response and the email.
 * New users get a Supabase invite email (service role, server-only); existing users
 * — or deployments without the service key — get a link to share manually.
 */
export const inviteMember = orgAction(
  { name: 'members.invite', capability: 'members.manage', rateLimit: [20, 60_000] },
  inviteMemberSchema,
  async ({ organizationId, email, role }, { supabase, role: actorRole }) => {
    if (!assignableRoles(actorRole).includes(role)) {
      throw new ActionError(appError('FORBIDDEN', 'You cannot assign that role.'));
    }
    const rows = unwrap(
      await supabase.rpc('create_invitation', {
        p_org_id: organizationId,
        p_email: email,
        p_role: role,
      }),
    );
    const token = rows[0]?.token;
    if (!token) throw new ActionError(appError('INTERNAL', 'Could not create the invitation.'));
    const link = inviteLink(token);

    let emailed = false;
    const admin = createAdminClient();
    if (admin) {
      const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: link });
      emailed = !error;
      if (error)
        logger.info('members.invite.email_skipped', { reason: error.code ?? error.message });
    }
    revalidatePath('/[orgSlug]/settings/members', 'page');
    return { link, emailed };
  },
);

export const revokeInvitation = orgAction(
  { name: 'members.revokeInvitation', capability: 'members.manage' },
  invitationIdSchema,
  async ({ invitationId }, { supabase }) => {
    unwrap(await supabase.rpc('revoke_invitation', { p_invitation_id: invitationId }));
    revalidatePath('/[orgSlug]/settings/members', 'page');
    return { ok: true as const };
  },
);

export const changeMemberRole = orgAction(
  { name: 'members.changeRole', capability: 'members.manage' },
  changeMemberRoleSchema.extend({ organizationId: z.uuid() }),
  async ({ memberId, role }, { supabase }) => {
    unwrap(await supabase.rpc('change_member_role', { p_member_id: memberId, p_role: role }));
    revalidatePath('/[orgSlug]/settings/members', 'page');
    return { ok: true as const };
  },
);

/** Remove a member, or leave the org when memberId is your own membership. */
export const removeMember = orgAction(
  { name: 'members.remove' },
  memberIdSchema,
  async ({ memberId }, { supabase }) => {
    unwrap(await supabase.rpc('remove_member', { p_member_id: memberId }));
    revalidatePath('/', 'layout');
    return { ok: true as const };
  },
);

export const acceptInvitation = authedAction(
  { name: 'members.acceptInvitation', rateLimit: [10, 60_000] },
  acceptInvitationSchema,
  async ({ token }, { supabase }) => {
    const { data, error } = await supabase.rpc('accept_invitation', { p_token: token });
    if (error) {
      throw new ActionError(
        error.code === '42501'
          ? appError(
              'FORBIDDEN',
              'This invitation was sent to a different email address. Sign in with that email.',
            )
          : appError('VALIDATION', error.message),
      );
    }
    revalidatePath('/', 'layout');
    return { slug: data.slug };
  },
);
