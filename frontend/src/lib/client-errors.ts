'use client';
/**
 * Sends browser-side errors to /api/client-errors (logged server-side → Vercel logs).
 * Capped per page load; URLs are sent without query strings (they can hold tokens).
 */
let sent = 0;
const seen = new Set<string>();

export function reportClientError(
  error: unknown,
  extra: { source: string; digest?: string } = { source: 'unknown' },
) {
  if (typeof window === 'undefined' || sent >= 10) return;
  const e =
    error instanceof Error
      ? error
      : new Error(typeof error === 'string' ? error : 'Non-error thrown');
  const key = `${e.message}|${extra.source}`;
  if (seen.has(key)) return;
  seen.add(key);
  sent++;
  const body = JSON.stringify({
    message: e.message.slice(0, 500),
    stack: (e.stack ?? '').slice(0, 4000),
    digest: extra.digest,
    source: extra.source,
    path: window.location.pathname,
  });
  try {
    if (!navigator.sendBeacon('/api/client-errors', new Blob([body], { type: 'application/json' })))
      throw new Error('beacon refused');
  } catch {
    void fetch('/api/client-errors', {
      method: 'POST',
      body,
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
    }).catch(() => undefined);
  }
}
