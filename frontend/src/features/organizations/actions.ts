'use server';
import { revalidatePath } from 'next/cache';
import { appError, fromPostgresError } from '@erp/shared';
import { IMAGE_EXT, sniffImageType } from '@/lib/files';
import { ActionError, authedAction, orgAction, unwrap } from '@/lib/safe-action';
import type { Json } from '@/types/database';
import {
  logoUploadSchema,
  onboardingSchema,
  switchOrganizationSchema,
  updateOrganizationActionSchema,
} from './schemas';

/** Onboarding: create an org (caller becomes owner) via the atomic `create_organization` RPC. */
export const createOrganization = authedAction(
  { name: 'org.create', rateLimit: [5, 60_000] },
  onboardingSchema,
  async (input, { supabase }) => {
    const { data, error } = await supabase.rpc('create_organization', {
      p_name: input.name,
      p_slug: input.slug,
      p_legal_name: input.legalName ?? '',
      p_ntn: input.ntn ?? '',
      p_strn: input.strn ?? '',
      p_address: input.address as Json,
      p_currency_code: input.currencyCode,
      p_locale: input.locale,
      p_timezone: input.timezone,
      p_fiscal_year_start_month: input.fiscalYearStartMonth,
      p_invoice_prefix: input.invoicePrefix,
      p_default_sales_tax_rate: Number(input.defaultSalesTaxRate),
      p_default_further_tax_rate: Number(input.defaultFurtherTaxRate),
    });
    if (error) {
      if (error.code === '23505') {
        throw new ActionError(
          appError('CONFLICT', 'That URL is taken.', { slug: ['That URL is already taken'] }),
        );
      }
      throw new ActionError(fromPostgresError(error));
    }
    revalidatePath('/', 'layout');
    return { id: data.id, slug: data.slug };
  },
);

/** Update the organization profile (owner/admin; column privileges guard plan/status). */
export const updateOrganization = orgAction(
  { name: 'org.update', capability: 'org.update' },
  updateOrganizationActionSchema,
  async ({ organizationId, ...input }, { supabase }) => {
    // Keys present in the payload are written; cleared optional text ('' → undefined) becomes NULL.
    const has = (k: keyof typeof input) => k in input;
    const patch = {
      ...(input.name !== undefined && { name: input.name }),
      ...(has('legalName') && { legal_name: input.legalName ?? null }),
      ...(has('ntn') && { ntn: input.ntn ?? null }),
      ...(has('strn') && { strn: input.strn ?? null }),
      ...(input.address !== undefined && {
        address: input.address as { [key: string]: Json | undefined },
      }),
      ...(input.currencyCode !== undefined && { currency_code: input.currencyCode }),
      ...(input.locale !== undefined && { locale: input.locale }),
      ...(input.timezone !== undefined && { timezone: input.timezone }),
      ...(input.fiscalYearStartMonth !== undefined && {
        fiscal_year_start_month: input.fiscalYearStartMonth,
      }),
      ...(input.invoicePrefix !== undefined && { invoice_prefix: input.invoicePrefix }),
    };
    const rows = unwrap(
      await supabase.from('organizations').update(patch).eq('id', organizationId).select('slug'),
    );
    if (rows.length === 0)
      throw new ActionError(appError('FORBIDDEN', 'You cannot edit this organization.'));
    revalidatePath(`/${rows[0]?.slug ?? ''}`, 'layout');
    return { ok: true as const };
  },
);

/** Remember the active org (used for "/" redirects). */
export const switchOrganization = orgAction(
  { name: 'org.switch' },
  switchOrganizationSchema,
  async ({ organizationId }, { supabase }) => {
    unwrap(await supabase.rpc('set_active_organization', { p_org_id: organizationId }));
    return { ok: true as const };
  },
);

const uploadLogoInner = orgAction(
  { name: 'org.uploadLogo', capability: 'org.update', rateLimit: [10, 60_000] },
  logoUploadSchema,
  async ({ organizationId, file }, { supabase }) => {
    const sniffed = await sniffImageType(file);
    if (!sniffed || sniffed !== file.type) {
      throw new ActionError(
        appError('VALIDATION', 'File content is not a valid image.', {
          file: ['Not a valid image'],
        }),
      );
    }
    const path = `${organizationId}/branding/logo-${String(Date.now())}.${IMAGE_EXT[sniffed] ?? 'img'}`;
    const { error: upErr } = await supabase.storage.from('org-assets').upload(path, file, {
      contentType: sniffed,
      upsert: false,
      cacheControl: '31536000',
    });
    if (upErr) throw new ActionError(appError('FORBIDDEN', 'Could not upload the logo.'));

    const { data: prev } = await supabase
      .from('organizations')
      .select('logo_path, slug')
      .eq('id', organizationId)
      .single();
    unwrap(
      await supabase.from('organizations').update({ logo_path: path }).eq('id', organizationId),
    );
    if (prev?.logo_path) await supabase.storage.from('org-assets').remove([prev.logo_path]);
    revalidatePath(`/${prev?.slug ?? ''}`, 'layout');
    return { path };
  },
);

/** Upload a logo (multipart). Validates size, declared MIME type and magic bytes. */
export async function uploadLogo(formData: FormData) {
  const organizationId = formData.get('organizationId');
  return uploadLogoInner({
    organizationId: typeof organizationId === 'string' ? organizationId : '',
    file: formData.get('file') as File,
  });
}
