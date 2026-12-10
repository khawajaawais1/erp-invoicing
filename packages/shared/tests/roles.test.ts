import { describe, expect, it } from 'vitest';
import {
  assignableRoles,
  can,
  canCreateOrganization,
  canDeleteEntries,
  hasAnyRole,
  hasMinRole,
} from '../src/roles';
import { deleteRecordSchema } from '../src/schemas';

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

describe('operations role', () => {
  it('does what inventory or sales may, but not payments, tax rules, closing or users', () => {
    expect(hasAnyRole('operations', ['inventory'])).toBe(true);
    expect(hasAnyRole('operations', ['sales'])).toBe(true);
    expect(hasAnyRole('operations', ['accountant'])).toBe(false);
    for (const c of [
      'sales.post',
      'purchases.write',
      'production.write',
      'vehicles.write',
      'stock.viewCost',
    ] as const)
      expect(can('operations', c)).toBe(true);
    for (const c of [
      'payments.write',
      'tax.manage',
      'periods.close',
      'members.manage',
      'settings.manage',
    ] as const)
      expect(can('operations', c)).toBe(false);
  });

  it('keeps purchases away from sales and viewers', () => {
    expect(can('sales', 'purchases.view')).toBe(false);
    expect(can('viewer', 'purchases.view')).toBe(false);
    expect(can('operations', 'purchases.view')).toBe(true);
  });
});

describe('canCreateOrganization', () => {
  it('lets owners and brand-new users create organizations, not staff', () => {
    expect(canCreateOrganization([])).toBe(true);
    expect(canCreateOrganization(['owner'])).toBe(true);
    expect(canCreateOrganization(['admin', 'owner'])).toBe(true);
    expect(canCreateOrganization(['admin'])).toBe(false);
    expect(canCreateOrganization(['operations', 'viewer'])).toBe(false);
  });
});

describe('canDeleteEntries', () => {
  it('is for the owner only', () => {
    expect(canDeleteEntries('owner')).toBe(true);
    for (const r of ['admin', 'accountant', 'operations', 'sales', 'inventory', 'viewer'] as const)
      expect(canDeleteEntries(r)).toBe(false);
    expect(canDeleteEntries(null)).toBe(false);
  });

  it('accepts only known entry types', () => {
    const base = {
      organizationId: '10000000-0000-4000-a000-000000000001',
      id: '10000000-0000-4000-a000-000000000002',
    };
    expect(deleteRecordSchema.safeParse({ ...base, kind: 'invoice' }).success).toBe(true);
    expect(deleteRecordSchema.safeParse({ ...base, kind: 'organization' }).success).toBe(false);
  });
});
