import { z } from 'zod';
import { updateOrganizationSchema, UPLOAD_LIMITS } from '@erp/shared';

export { onboardingSchema, type OnboardingInput, type OnboardingData } from '@erp/shared';

export const updateOrganizationActionSchema = updateOrganizationSchema.extend({
  organizationId: z.uuid(),
});
export type UpdateOrganizationActionInput = z.input<typeof updateOrganizationActionSchema>;

export const switchOrganizationSchema = z.object({ organizationId: z.uuid() });

export const logoUploadSchema = z.object({
  organizationId: z.uuid(),
  file: z
    .instanceof(File, { error: 'Choose an image' })
    .refine((f) => f.size > 0, 'Choose an image')
    .refine((f) => f.size <= UPLOAD_LIMITS.logo.maxBytes, 'Logo must be 1 MB or smaller')
    .refine(
      (f) => (UPLOAD_LIMITS.logo.mimeTypes as readonly string[]).includes(f.type),
      'Use a PNG, JPEG or WebP image',
    ),
});

/** Onboarding wizard steps → fields validated before moving on. */
export const ONBOARDING_STEPS = [
  { key: 'business', title: 'Business', fields: ['name', 'slug', 'legalName'] },
  { key: 'tax', title: 'Tax registration', fields: ['ntn', 'strn', 'address'] },
  {
    key: 'preferences',
    title: 'Preferences',
    fields: [
      'currencyCode',
      'locale',
      'timezone',
      'fiscalYearStartMonth',
      'invoicePrefix',
      'defaultSalesTaxRate',
      'defaultFurtherTaxRate',
    ],
  },
  { key: 'logo', title: 'Logo', fields: [] },
] as const;
