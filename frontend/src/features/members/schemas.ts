import { z } from 'zod';
export {
  acceptInvitationSchema,
  changeMemberRoleSchema,
  inviteMemberSchema,
  type AcceptInvitationInput,
  type ChangeMemberRoleInput,
  type InviteMemberInput,
} from '@erp/shared';

export const memberIdSchema = z.object({ organizationId: z.uuid(), memberId: z.uuid() });
export const invitationIdSchema = z.object({ organizationId: z.uuid(), invitationId: z.uuid() });
