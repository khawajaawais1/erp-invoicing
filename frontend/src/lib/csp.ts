/**
 * Content-Security-Policy with a per-request nonce (set in middleware). Scripts run only
 * if they carry the nonce or were loaded by one ('strict-dynamic'), so an injected
 * <script> or inline handler can't execute. Edge-safe: no Node imports.
 */
export function buildCsp(nonce: string, opts: { supabaseUrl: string; isDev: boolean }) {
  const ws = opts.supabaseUrl.replace(/^http/, 'ws');
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${opts.isDev ? " 'unsafe-eval'" : ''}`,
    // React and Radix set inline style attributes; styles can't execute code.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${opts.supabaseUrl}`,
    "font-src 'self' data:",
    `connect-src 'self' ${opts.supabaseUrl} ${ws}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    'report-uri /api/csp-report',
  ].join('; ');
}

export function newNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
