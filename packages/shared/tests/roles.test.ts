import { describe, expect, it } from 'vitest';
import { assignableRoles, can, hasAnyRole, hasMinRole } from '../src/roles';

describe('roles', () => {
  it('ranks hierarchical roles', () => {
    expect(hasMinRole('owner', 'admin')).toBe(true);
    expect(hasMinRole('accountant', 'admin')).toBe(false);
    expect(hasMinRole('viewer', 'viewer')).toBe(true);
    expect(hasMinRole(null, 'viewer')).toBe(false);
  });

  it('treats sales and inventory as lateral', () => {
    expect(hasMinRole('sales', 'accountant')).toBe(false);
    expect(hasAnyRole('sales', ['inventory'])).toBe(false);
    expect(hasAnyRole('inventory', ['inventory'])).toBe(true);
    expect(hasAnyRole('admin', ['inventory'])).toBe(true);
  });

  it('applies the capability matrix', () => {
    expect(can('inventory', 'stock.adjust')).toBe(true);
    expect(can('sales', 'stock.adjust')).toBe(false);
    expect(can('viewer', 'reports.view')).toBe(true);
    expect(can('accountant', 'periods.reopen')).toBe(false);
  });

  it('limits assignable roles', () => {
    expect(assignableRoles('admin')).not.toContain('owner');
    expect(assignableRoles('owner')).toContain('owner');
    expect(assignableRoles('sales')).toEqual([]);
  });
});
