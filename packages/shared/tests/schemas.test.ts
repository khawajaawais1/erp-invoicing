import { describe, expect, it } from 'vitest';
import { onboardingSchema, signUpSchema, slugify } from '../src/schemas';
import { fiscalYearOf, formatDocumentNumber } from '../src/fiscal';

describe('schemas', () => {
  it('applies onboarding defaults and normalisation', () => {
    const r = onboardingSchema.parse({
      name: ' Acme Fuels ',
      slug: 'Acme-Fuels',
      address: { city: 'Lahore', email: '' },
      invoicePrefix: 'acme',
    });
    expect(r.name).toBe('Acme Fuels');
    expect(r.slug).toBe('acme-fuels');
    expect(r.invoicePrefix).toBe('ACME');
    expect(r.currencyCode).toBe('PKR');
    expect(r.fiscalYearStartMonth).toBe(7);
    expect(r.defaultSalesTaxRate).toBe('18');
    expect(r.address.email).toBeUndefined();
  });

  it('rejects bad rates and slugs', () => {
    expect(onboardingSchema.safeParse({ name: 'x', slug: '-bad', address: {} }).success).toBe(
      false,
    );
    expect(
      onboardingSchema.safeParse({
        name: 'x',
        slug: 'ok-slug',
        address: {},
        defaultSalesTaxRate: '101',
      }).success,
    ).toBe(false);
  });

  it('rejects reserved slugs', () => {
    expect(onboardingSchema.safeParse({ name: 'x', slug: 'admin', address: {} }).success).toBe(
      false,
    );
    expect(onboardingSchema.safeParse({ name: 'x', slug: 'login', address: {} }).success).toBe(
      false,
    );
  });

  it('enforces password policy and confirmation', () => {
    const base = {
      fullName: 'Ali',
      email: 'A@B.com',
      password: 'abcdefghi1',
      confirmPassword: 'abcdefghi1',
    };
    const ok = signUpSchema.parse(base);
    expect(ok.email).toBe('a@b.com');
    expect(signUpSchema.safeParse({ ...base, confirmPassword: 'x' }).success).toBe(false);
    expect(
      signUpSchema.safeParse({ ...base, password: 'short1', confirmPassword: 'short1' }).success,
    ).toBe(false);
  });

  it('slugifies names', () => {
    expect(slugify('Al-Noor Petroleum (Pvt) Ltd.')).toBe('al-noor-petroleum-pvt-ltd');
    expect(slugify('Café Ünïcode')).toBe('cafe-unicode');
  });
});

describe('fiscal', () => {
  it('labels fiscal year by end year for July start', () => {
    expect(fiscalYearOf(new Date(Date.UTC(2026, 5, 30)), 7)).toBe(2026);
    expect(fiscalYearOf(new Date(Date.UTC(2026, 6, 1)), 7)).toBe(2027);
    expect(fiscalYearOf(new Date(Date.UTC(2026, 11, 2)), 1)).toBe(2026);
  });

  it('formats document numbers', () => {
    expect(formatDocumentNumber('INV', 2026, 123)).toBe('INV-2026-000123');
  });
});
