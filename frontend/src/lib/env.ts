import { createEnv } from '@t3-oss/env-nextjs';
import { z } from 'zod';

/**
 * Validated environment. Import `env` instead of reading process.env directly.
 * Set SKIP_ENV_VALIDATION=1 only for CI builds/tests without real secrets.
 */
export const env = createEnv({
  server: {
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
    RESEND_API_KEY: z.string().min(10).optional(),
    /** e.g. "Invoices <invoices@mail.darsbrothers.com>" — the domain must be verified in Resend. */
    EMAIL_FROM: z.string().min(3).optional(),
    /** Test/proxy overrides; leave unset in production. */
    RESEND_API_URL: z.url().optional(),
    FBR_API_BASE_URL: z.url().optional(),
    /** Static-IP proxy for FBR calls (set by the Fixie Vercel integration). */
    FIXIE_URL: z.url().optional(),
    AUTH_RATE_LIMIT_MULTIPLIER: z.coerce.number().int().min(1).max(100).default(1),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  },
  client: {
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
    NEXT_PUBLIC_SITE_URL: z.url().default('http://localhost:3000'),
  },
  runtimeEnv: {
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    RESEND_API_URL: process.env.RESEND_API_URL,
    FBR_API_BASE_URL: process.env.FBR_API_BASE_URL,
    FIXIE_URL: process.env.FIXIE_URL,
    AUTH_RATE_LIMIT_MULTIPLIER: process.env.AUTH_RATE_LIMIT_MULTIPLIER,
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
