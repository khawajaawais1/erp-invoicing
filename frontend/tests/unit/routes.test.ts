import { describe, expect, it } from 'vitest';
import { isAuthOnlyPath, isPublicPath, safeNextPath, safeRedirectFromUrl } from '@/lib/routes';

describe('route guards', () => {
  it('classifies public paths', () => {
    expect(isPublicPath('/login')).toBe(true);
    expect(isPublicPath('/auth/confirm')).toBe(true);
    expect(isPublicPath('/accept-invite')).toBe(true);
    expect(isPublicPath('/loginx')).toBe(false);
    expect(isPublicPath('/demo/settings')).toBe(false);
    expect(isPublicPath('/')).toBe(false);
  });

  it('bounces signed-in users only from auth forms', () => {
    expect(isAuthOnlyPath('/signup')).toBe(true);
    expect(isAuthOnlyPath('/accept-invite')).toBe(false);
  });
});

describe('open-redirect protection', () => {
  it.each([
    ['/demo/sales?x=1', '/demo/sales?x=1'],
    ['https://evil.example/x', '/'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['javascript:alert(1)', '/'],
    [null, '/'],
  ])('safeNextPath(%s) → %s', (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it('accepts absolute URLs only on the same origin', () => {
    expect(
      safeRedirectFromUrl('http://localhost:3000/accept-invite?token=abc', 'http://localhost:3000'),
    ).toBe('/accept-invite?token=abc');
    expect(safeRedirectFromUrl('https://evil.example/', 'http://localhost:3000')).toBe('/');
  });
});
