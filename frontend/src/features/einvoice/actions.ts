'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { outgoingIp, viaStaticIp } from '@/lib/einvoice/egress';
import { ActionError, orgAction, unwrap } from '@/lib/safe-action';
import { appError } from '@erp/shared';

export const saveEinvoiceSettings = orgAction(
  { name: 'einvoice.settings', capability: 'settings.manage' },
  z.object({
    organizationId: z.uuid(),
    enabled: z.boolean(),
    environment: z.enum(['sandbox', 'production']),
    defaultScenario: z.string().regex(/^SN[0-9]{3}$/),
  }),
  async (d, { supabase }) => {
    unwrap(
      await supabase.rpc('save_einvoice_settings', {
        p_org_id: d.organizationId,
        p_enabled: d.enabled,
        p_environment: d.environment,
        p_default_scenario: d.defaultScenario,
      }),
    );
    revalidatePath('/[orgSlug]/settings/fbr', 'page');
    return { ok: true as const };
  },
);

export const setEinvoiceToken = orgAction(
  { name: 'einvoice.token', capability: 'settings.manage' },
  z.object({
    organizationId: z.uuid(),
    environment: z.enum(['sandbox', 'production']),
    token: z.union([
      z.literal(''),
      z.string().trim().min(10, 'This does not look like an FBR token').max(4000),
    ]),
  }),
  async (d, { supabase }) => {
    unwrap(
      await supabase.rpc('set_einvoice_token', {
        p_org_id: d.organizationId,
        p_environment: d.environment,
        p_token: d.token,
      }),
    );
    revalidatePath('/[orgSlug]/settings/fbr', 'page');
    return { ok: true as const };
  },
);

/** Shows the IP address FBR will see, to compare with the PRAL whitelist. */
export const checkFbrOutgoingIp = orgAction(
  { name: 'einvoice.ip', capability: 'settings.manage' },
  z.object({ organizationId: z.uuid() }),
  async () => {
    try {
      return { ip: await outgoingIp(), staticIp: viaStaticIp() };
    } catch (e) {
      throw new ActionError(
        appError('INTERNAL', e instanceof Error ? e.message : 'Could not check the IP address'),
      );
    }
  },
);
