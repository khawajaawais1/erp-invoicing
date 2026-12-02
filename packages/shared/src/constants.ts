/** ISO-4217 currencies offered in onboarding. Extend freely. */
export const CURRENCIES = ['PKR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'INR', 'BDT', 'UAH'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const DEFAULT_CURRENCY: CurrencyCode = 'PKR';
export const DEFAULT_LOCALE = 'en-PK';
export const DEFAULT_TIMEZONE = 'Asia/Karachi';
/** Pakistan's fiscal year starts in July. */
export const DEFAULT_FISCAL_YEAR_START_MONTH = 7;

/** Upload constraints, enforced in Server Actions *and* Storage bucket config. */
export const UPLOAD_LIMITS = {
  logo: {
    maxBytes: 1024 * 1024,
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp'] as const,
  },
} as const;

export const ORG_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
export const INVOICE_PREFIX_PATTERN = /^[A-Z0-9-]{1,10}$/;

/** Cookie that remembers the last active organization slug. */
export const ACTIVE_ORG_COOKIE = 'erp_active_org';

/** Slugs that collide with top-level routes. Mirrored by a CHECK on organizations.slug. */
export const RESERVED_SLUGS = [
  'admin',
  'api',
  'app',
  'auth',
  'login',
  'logout',
  'signup',
  'onboarding',
  'settings',
  'accept-invite',
  'verify',
  'magic-link',
  'forgot-password',
  'reset-password',
  'suspended',
  'static',
  'public',
  'www',
  'help',
  'support',
  'billing',
] as const;
