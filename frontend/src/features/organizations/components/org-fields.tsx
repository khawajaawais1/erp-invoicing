'use client';
import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { CURRENCIES, PROVINCE_LABELS, PROVINCES } from '@erp/shared';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { FormField, fieldAria } from '@/components/shared/form-field';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const TIMEZONES = [
  'Asia/Karachi',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Europe/Kiev',
  'Europe/London',
  'UTC',
  'America/New_York',
];
const LOCALES = [
  ['en-PK', 'English (Pakistan)'],
  ['ur-PK', 'Urdu (Pakistan)'],
  ['en-US', 'English (US)'],
  ['en-GB', 'English (UK)'],
  ['en-AE', 'English (UAE)'],
  ['ar-SA', 'Arabic (Saudi Arabia)'],
  ['uk-UA', 'Ukrainian'],
] as const;

/** Shape shared by the onboarding wizard and the settings form (field names match onboardingSchema). */
export interface OrgFieldValues {
  name: string;
  slug?: string;
  legalName?: string;
  ntn?: string;
  strn?: string;
  address: {
    line1?: string;
    line2?: string;
    city?: string;
    province?: string;
    postalCode?: string;
    country?: string;
    phone?: string;
    email?: string;
  };
  currencyCode?: string;
  locale?: string;
  timezone?: string;
  fiscalYearStartMonth?: number | string;
  invoicePrefix?: string;
  defaultSalesTaxRate?: string;
  defaultFurtherTaxRate?: string;
}

interface Props {
  register: UseFormRegister<OrgFieldValues>;
  errors: FieldErrors<OrgFieldValues>;
  disabled?: boolean;
}

export function BusinessFields({
  register,
  errors,
  disabled,
  showSlug,
}: Props & { showSlug?: boolean }) {
  return (
    <div className="grid gap-4">
      <FormField id="name" label="Business name" required error={errors.name?.message}>
        <Input
          disabled={disabled}
          autoComplete="organization"
          {...fieldAria('name', errors.name?.message)}
          {...register('name')}
        />
      </FormField>
      {showSlug && (
        <FormField
          id="slug"
          label="Workspace URL"
          required
          hint="Lowercase letters, digits and dashes."
          error={errors.slug?.message}
        >
          <div className="flex items-center rounded-md border border-input focus-within:outline-2 focus-within:outline-ring">
            <span className="pl-3 text-sm text-muted-foreground">/</span>
            <Input
              className="border-0 shadow-none focus-visible:outline-none"
              {...fieldAria('slug', errors.slug?.message)}
              {...register('slug')}
            />
          </div>
        </FormField>
      )}
      <FormField
        id="legalName"
        label="Legal name"
        hint="As registered, printed on invoices."
        error={errors.legalName?.message}
      >
        <Input
          disabled={disabled}
          {...fieldAria('legalName', errors.legalName?.message)}
          {...register('legalName')}
        />
      </FormField>
    </div>
  );
}

export function TaxAddressFields({ register, errors, disabled }: Props) {
  const a = errors.address;
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="ntn" label="NTN" hint="National Tax Number" error={errors.ntn?.message}>
          <Input
            disabled={disabled}
            placeholder="1234567-8"
            {...fieldAria('ntn', errors.ntn?.message)}
            {...register('ntn')}
          />
        </FormField>
        <FormField
          id="strn"
          label="STRN"
          hint="Sales Tax Registration Number"
          error={errors.strn?.message}
        >
          <Input
            disabled={disabled}
            {...fieldAria('strn', errors.strn?.message)}
            {...register('strn')}
          />
        </FormField>
      </div>
      <FormField id="address.line1" label="Address" error={a?.line1?.message}>
        <Input
          disabled={disabled}
          autoComplete="address-line1"
          {...fieldAria('address.line1', a?.line1?.message)}
          {...register('address.line1')}
        />
      </FormField>
      <Input
        disabled={disabled}
        aria-label="Address line 2"
        autoComplete="address-line2"
        {...register('address.line2')}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="address.city" label="City" error={a?.city?.message}>
          <Input
            disabled={disabled}
            autoComplete="address-level2"
            {...register('address.city')}
            id="address.city"
          />
        </FormField>
        <FormField id="address.province" label="Province / state" error={a?.province?.message}>
          <NativeSelect disabled={disabled} {...register('address.province')} id="address.province">
            <option value="">—</option>
            {PROVINCES.map((p) => (
              <option key={p} value={p}>
                {PROVINCE_LABELS[p]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="address.postalCode" label="Postal code" error={a?.postalCode?.message}>
          <Input
            disabled={disabled}
            autoComplete="postal-code"
            {...register('address.postalCode')}
            id="address.postalCode"
          />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="address.phone" label="Phone" error={a?.phone?.message}>
          <Input
            disabled={disabled}
            type="tel"
            autoComplete="tel"
            {...register('address.phone')}
            id="address.phone"
          />
        </FormField>
        <FormField id="address.email" label="Business email" error={a?.email?.message}>
          <Input
            disabled={disabled}
            type="email"
            autoComplete="email"
            {...fieldAria('address.email', a?.email?.message)}
            {...register('address.email')}
          />
        </FormField>
      </div>
    </div>
  );
}

export function PreferenceFields({
  register,
  errors,
  disabled,
  showTaxDefaults,
}: Props & { showTaxDefaults?: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField id="currencyCode" label="Currency" error={errors.currencyCode?.message}>
        <NativeSelect disabled={disabled} id="currencyCode" {...register('currencyCode')}>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="locale" label="Number & date format" error={errors.locale?.message}>
        <NativeSelect disabled={disabled} id="locale" {...register('locale')}>
          {LOCALES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="timezone" label="Time zone" error={errors.timezone?.message}>
        <NativeSelect disabled={disabled} id="timezone" {...register('timezone')}>
          {TIMEZONES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField
        id="fiscalYearStartMonth"
        label="Fiscal year starts"
        hint="Pakistan: July"
        error={errors.fiscalYearStartMonth?.message}
      >
        <NativeSelect
          disabled={disabled}
          id="fiscalYearStartMonth"
          {...register('fiscalYearStartMonth')}
        >
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField
        id="invoicePrefix"
        label="Invoice prefix"
        hint="e.g. INV → INV-2026-000123"
        error={errors.invoicePrefix?.message}
      >
        <Input
          disabled={disabled}
          className="uppercase"
          {...fieldAria('invoicePrefix', errors.invoicePrefix?.message)}
          {...register('invoicePrefix')}
        />
      </FormField>
      {showTaxDefaults && (
        <>
          <FormField
            id="defaultSalesTaxRate"
            label="Default sales tax %"
            hint="Becomes your first tax rule; editable later."
            error={errors.defaultSalesTaxRate?.message}
          >
            <Input
              inputMode="decimal"
              {...fieldAria('defaultSalesTaxRate', errors.defaultSalesTaxRate?.message)}
              {...register('defaultSalesTaxRate')}
            />
          </FormField>
          <FormField
            id="defaultFurtherTaxRate"
            label="Further tax % (unregistered buyers)"
            error={errors.defaultFurtherTaxRate?.message}
          >
            <Input
              inputMode="decimal"
              {...fieldAria('defaultFurtherTaxRate', errors.defaultFurtherTaxRate?.message)}
              {...register('defaultFurtherTaxRate')}
            />
          </FormField>
        </>
      )}
    </div>
  );
}
