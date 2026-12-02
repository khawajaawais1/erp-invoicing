import { describe, expect, it } from 'vitest';
import { listQuerySchema, partySchema, productSchema, transferStockSchema } from '../src/schemas';

const org = '10000000-0000-4000-a000-000000000001';
const unit = '10000000-0000-4000-a000-000000000002';

describe('master data schemas', () => {
  it('normalises product input', () => {
    const p = productSchema.parse({
      organizationId: org,
      sku: 'TOL-001',
      name: ' Toluene ',
      baseUnitId: unit,
      categoryId: '',
    });
    expect(p.name).toBe('Toluene');
    expect(p.categoryId).toBeUndefined();
    expect(p.saleRate).toBe('0');
    expect(p.taxCategory).toBe('standard');
  });

  it('requires a tax number for registered parties', () => {
    const base = {
      organizationId: org,
      name: 'Acme',
      isCustomer: true,
      taxStatus: 'registered' as const,
    };
    expect(partySchema.safeParse(base).success).toBe(false);
    expect(partySchema.safeParse({ ...base, ntn: '1234567-8' }).success).toBe(true);
    expect(partySchema.safeParse({ organizationId: org, name: 'X' }).success).toBe(false); // neither customer nor supplier
  });

  it('validates CNIC format', () => {
    const base = { organizationId: org, name: 'Ali', isCustomer: true };
    expect(partySchema.safeParse({ ...base, cnic: '35202-1234567-1' }).success).toBe(true);
    expect(partySchema.safeParse({ ...base, cnic: '123' }).success).toBe(false);
  });

  it('rejects transfers to the same warehouse', () => {
    const r = transferStockSchema.safeParse({
      organizationId: org,
      productId: unit,
      unitId: unit,
      fromWarehouseId: org,
      toWarehouseId: org,
      qty: '1',
    });
    expect(r.success).toBe(false);
  });

  it('coerces and sanitises list query params', () => {
    expect(
      listQuerySchema.parse({ page: '3', size: '50', sort: 'name', dir: 'desc', q: ' tol ' }),
    ).toEqual({
      page: 3,
      size: 50,
      sort: 'name',
      dir: 'desc',
      q: 'tol',
      status: 'active',
    });
    expect(
      listQuerySchema.parse({ page: '-1', size: '999', sort: 'name; drop', dir: 'x' }),
    ).toEqual({
      page: 1,
      size: 25,
      sort: undefined,
      dir: 'asc',
      q: undefined,
      status: 'active',
    });
  });
});
