import { describe, expect, it } from 'vitest';
import { buildCsp, newNonce } from '@/lib/csp';

describe('CSP', () => {
  it('uses a nonce and strict-dynamic, never unsafe-inline for scripts', () => {
    const csp = buildCsp('abc123', { supabaseUrl: 'https://x.supabase.co', isDev: false });
    const script = csp.split('; ').find((d) => d.startsWith('script-src')) ?? '';
    expect(script).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("connect-src 'self' https://x.supabase.co wss://x.supabase.co");
  });
  it('allows eval only in development', () => {
    expect(buildCsp('n', { supabaseUrl: '', isDev: true })).toContain("'unsafe-eval'");
  });
  it('makes a fresh 128-bit nonce each time', () => {
    const a = newNonce();
    expect(atob(a)).toHaveLength(16);
    expect(newNonce()).not.toBe(a);
  });
});

describe('CSP reporting', () => {
  it('reports violations to our endpoint', () => {
    expect(buildCsp('n', { supabaseUrl: '', isDev: false })).toContain(
      'report-uri /api/csp-report',
    );
  });
});
