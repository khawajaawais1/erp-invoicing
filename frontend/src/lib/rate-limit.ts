import 'server-only';

/**
 * Fixed-window, in-memory rate limiter for auth Server Actions.
 * Per serverless instance only — Supabase Auth's own rate limits (config.jsonc →
 * auth.rate_limit) are the authoritative guard. This blunts bursts and gives users a
 * friendly message before Supabase rejects them.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: boolean; retryAfterMs: number } {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    }
    return { ok: true, retryAfterMs: 0 };
  }
  bucket.count += 1;
  return bucket.count > limit
    ? { ok: false, retryAfterMs: bucket.resetAt - now }
    : { ok: true, retryAfterMs: 0 };
}

/** Test helper. */
export function __resetRateLimits() {
  buckets.clear();
}
