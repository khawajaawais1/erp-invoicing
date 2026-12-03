'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { fromPostgresError, slugSchema } from '@erp/shared';
import { ActionError, authedAction } from '@/lib/safe-action';

/** Platform-admin actions. Every RPC re-checks is_platform_admin() in the database. */
function rpcError(e: { code?: string; message?: string }): ActionError {
  const mapped = fromPostgresError(e);
  if (e.code === '23505')
    return new ActionError({ ...mapped, message: 'That address (slug) is already taken.' });
  return new ActionError(
    mapped.code === 'INTERNAL' ? mapped : { ...mapped, message: e.message ?? mapped.message },
  );
}

export const adminSetOrgStatus = authedAction(
  { name: 'admin.orgStatus' },
  z.object({ organizationId: z.uuid(), status: z.enum(['active', 'suspended']) }),
  async ({ organizationId, status }, { supabase }) => {
    const { error } = await supabase.rpc('admin_set_org_status', {
      p_org_id: organizationId,
      p_status: status,
    });
    if (error) throw rpcError(error);
    revalidatePath('/admin');
    return { ok: true as const };
  },
);

export const adminSetOrgPlan = authedAction(
  { name: 'admin.orgPlan' },
  z.object({ organizationId: z.uuid(), planId: z.uuid() }),
  async ({ organizationId, planId }, { supabase }) => {
    const { error } = await supabase.rpc('admin_set_org_plan', {
      p_org_id: organizationId,
      p_plan_id: planId,
    });
    if (error) throw rpcError(error);
    revalidatePath('/admin');
    return { ok: true as const };
  },
);

const limit = z.coerce.number().int('Whole number').min(1, 'At least 1').max(100_000_000);

export const adminSavePlan = authedAction(
  { name: 'admin.plan' },
  z.object({
    id: z.uuid().optional(),
    code: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_]{2,30}$/, '2–30 lowercase letters, digits or _'),
    name: z.string().trim().min(1).max(60),
    maxUsers: limit,
    maxProducts: limit,
    maxInvoicesPerMonth: limit,
    maxStorageMb: limit,
    isDefault: z.boolean(),
  }),
  async (d, { supabase }) => {
    const { error } = await supabase.rpc('admin_save_plan', {
      ...(d.id && { p_id: d.id }),
      p_code: d.code,
      p_name: d.name,
      p_max_users: d.maxUsers,
      p_max_products: d.maxProducts,
      p_max_invoices_per_month: d.maxInvoicesPerMonth,
      p_max_storage_mb: d.maxStorageMb,
      p_is_default: d.isDefault,
    });
    if (error) throw rpcError(error);
    revalidatePath('/admin');
    return { ok: true as const };
  },
);

export const adminCreateOrganization = authedAction(
  { name: 'admin.createOrg' },
  z.object({
    name: z.string().trim().min(1, 'Enter a name').max(120),
    slug: slugSchema,
    ownerEmail: z.email('Enter the owner’s email'),
    planId: z.uuid().optional(),
  }),
  async (d, { supabase }) => {
    const { data, error } = await supabase.rpc('admin_create_organization', {
      p_name: d.name,
      p_slug: d.slug,
      p_owner_email: d.ownerEmail,
      ...(d.planId && { p_plan_id: d.planId }),
    });
    if (error) throw rpcError(error);
    revalidatePath('/admin');
    return { id: data.id, slug: data.slug };
  },
);
