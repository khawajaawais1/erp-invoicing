import { z } from 'zod';
import { ORG_ROLES } from '../roles';
import { email, uuid } from './common';

export const inviteMemberSchema = z.object({
  organizationId: uuid,
  email,
  role: z.enum(ORG_ROLES).refine((r) => r !== 'owner', 'Ownership is transferred, not invited'),
});
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;

export const acceptInvitationSchema = z.object({
  token: z
    .string()
    .min(32)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/),
});
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;

export const changeMemberRoleSchema = z.object({
  memberId: uuid,
  role: z.enum(ORG_ROLES),
});
export type ChangeMemberRoleInput = z.infer<typeof changeMemberRoleSchema>;
