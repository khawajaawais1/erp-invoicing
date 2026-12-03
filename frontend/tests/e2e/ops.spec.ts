import { expect, test } from '@playwright/test';

/** Phase 8: security headers, health check, error and CSP reporting endpoints. */
test('pages carry a nonce-based CSP and the other security headers', async ({ page }) => {
  const res = await page.goto('/login');
  const h = res?.headers() ?? {};
  expect(h['content-security-policy']).toMatch(
    /script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/,
  );
  expect(h['content-security-policy']).not.toContain("'unsafe-inline' 'strict-dynamic'");
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['strict-transport-security']).toContain('max-age=');
  // a second request gets a different nonce
  const again = (await page.request.get('/login')).headers()['content-security-policy'];
  expect(again).not.toBe(h['content-security-policy']);
});

test('health check reports the app and Supabase as up', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ status: 'ok', supabase: 'ok' });
});

test('browser error reports are accepted, validated and size-limited', async ({ request }) => {
  const ok = await request.post('/api/client-errors', {
    data: { message: 'Boom', stack: 'Error: Boom\n at x', source: 'e2e', path: '/demo/sales' },
  });
  expect(ok.status()).toBe(204);
  // URLs with query strings (could hold tokens) are refused
  const withQuery = await request.post('/api/client-errors', {
    data: { message: 'x', source: 'e2e', path: '/auth/confirm?token_hash=secret' },
  });
  expect(withQuery.status()).toBe(400);
  const huge = await request.post('/api/client-errors', {
    data: { message: 'x'.repeat(7000), source: 'e2e', path: '/' },
  });
  expect(huge.status()).toBe(413);
  const csp = await request.post('/api/csp-report', {
    data: {
      'csp-report': {
        'violated-directive': 'script-src',
        'blocked-uri': 'https://evil.example/x.js?a=1',
        'document-uri': 'http://localhost/demo?x=1',
      },
    },
  });
  expect(csp.status()).toBe(204);
});
