/** Paths reachable without a session. Everything else requires sign-in (middleware). */
export const PUBLIC_PATHS = [
  '/login',
  '/signup',
  '/magic-link',
  '/forgot-password',
  '/verify',
  '/auth',
  '/accept-invite',
  // ops endpoints: uptime monitor, browser error and CSP reports (no session needed)
  '/api/health',
  '/api/client-errors',
  '/api/csp-report',
] as const;

/** Auth pages a signed-in user should be bounced away from. */
export const AUTH_ONLY_PATHS = ['/login', '/signup', '/magic-link', '/forgot-password'] as const;

function matches(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => matches(pathname, p));
}

export function isAuthOnlyPath(pathname: string): boolean {
  return AUTH_ONLY_PATHS.some((p) => matches(pathname, p));
}

/**
 * Sanitise a post-login redirect target: only same-origin relative paths are allowed,
 * preventing open redirects via ?next=https://evil.example.
 */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next) return fallback;
  try {
    const url = new URL(next, 'http://local.invalid');
    if (url.origin !== 'http://local.invalid') {
      return fallback;
    }
    if (!url.pathname.startsWith('/') || url.pathname.startsWith('//')) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

/** Like safeNextPath but also accepts absolute URLs on `origin` (email templates send full URLs). */
export function safeRedirectFromUrl(
  next: string | null | undefined,
  origin: string,
  fallback = '/',
): string {
  if (!next) return fallback;
  try {
    const url = new URL(next, origin);
    if (url.origin !== origin) return fallback;
    return safeNextPath(`${url.pathname}${url.search}${url.hash}`, fallback);
  } catch {
    return fallback;
  }
}

export const orgPath = (slug: string, sub = '') =>
  `/${slug}${sub ? `/${sub.replace(/^\//, '')}` : ''}`;
