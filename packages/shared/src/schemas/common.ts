import { z } from 'zod';

// No JIT compilation (it uses `new Function`): the app's CSP forbids eval, and validation
// speed is irrelevant at form sizes. Applies wherever these schemas are imported.
z.config({ jitless: true });

/** Trimmed non-empty string. */
export const requiredText = (max = 200) =>
  z
    .string()
    .trim()
    .min(1, 'Required')
    .max(max, `Must be at most ${String(max)} characters`);

/** Optional trimmed string that normalises '' to undefined. */
export const optionalText = (max = 200) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${String(max)} characters`)
    .optional()
    .transform((v) => (v === '' ? undefined : v));

export const uuid = z.uuid();

/** Decimal as string (forms send strings; we never parse money into floats). */
export const decimalString = (opts: { min?: number; max?: number; dp?: number } = {}) => {
  const dp = opts.dp ?? 4;
  const re = new RegExp(`^-?\\d{1,14}(\\.\\d{1,${String(dp)}})?$`);
  return z
    .string()
    .trim()
    .regex(re, `Enter a number with up to ${String(dp)} decimals`)
    .refine((v) => opts.min === undefined || Number(v) >= opts.min, {
      error: `Must be ≥ ${String(opts.min)}`,
    })
    .refine((v) => opts.max === undefined || Number(v) <= opts.max, {
      error: `Must be ≤ ${String(opts.max)}`,
    });
};

export const email = z.email('Enter a valid email address').trim().toLowerCase();
