import { describe, expect, it } from 'vitest';
import { ALL_MODULES, findModule } from '@/lib/modules';
import { RESERVED_SLUGS } from '@erp/shared';

describe('module registry', () => {
  it('has unique keys and paths', () => {
    expect(new Set(ALL_MODULES.map((m) => m.key)).size).toBe(ALL_MODULES.length);
    expect(new Set(ALL_MODULES.map((m) => m.path)).size).toBe(ALL_MODULES.length);
  });

  it('resolves the longest matching module', () => {
    expect(findModule('')?.key).toBe('dashboard');
    expect(findModule('/settings/members')?.key).toBe('members');
    expect(findModule('settings/profile')?.key).toBe('settings');
    expect(findModule('sales/123')?.key).toBe('sales');
    expect(findModule('nope')).toBeUndefined();
  });

  it('never lets an org slug shadow a top-level route', () => {
    for (const r of ['admin', 'onboarding', 'login', 'accept-invite', 'auth']) {
      expect(RESERVED_SLUGS).toContain(r);
    }
  });
});
