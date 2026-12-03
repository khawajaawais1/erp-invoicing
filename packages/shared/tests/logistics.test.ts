import { describe, expect, it } from 'vitest';
import { deliverySchema, tripLoad, tripSchema, vehicleSchema } from '../src';

const org = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-00000000000a';
const id2 = '00000000-0000-4000-8000-00000000000b';

describe('tripLoad', () => {
  it('adds litres and kg and compares with capacity', () => {
    const l = tripLoad(
      [
        { liters: '5000', kg: 0 },
        { liters: '1000', kg: '1000' },
      ],
      { liters: 6000 },
    );
    expect(l.liters.toString()).toBe('6000');
    expect(l.kg.toString()).toBe('1000');
    expect(l.litersPct?.toString()).toBe('100');
    expect(l.kgPct).toBeNull();
    expect(l.overCapacity).toBe(false);
  });

  it('flags a load above capacity', () => {
    const l = tripLoad([{ liters: '6000.5', kg: 0 }], { liters: '6000' });
    expect(l.litersPct?.toString()).toBe('100');
    expect(l.overCapacity).toBe(true);
    expect(tripLoad([{ liters: 0, kg: 3500 }], { kg: 3000 }).kgPct?.toString()).toBe('116.7');
  });
});

describe('logistics schemas', () => {
  it('upper-cases registration numbers and drops empty numbers', () => {
    const v = vehicleSchema.parse({
      organizationId: org,
      registrationNo: ' les-1234 ',
      vehicleType: 'tanker',
      ownership: 'own',
      capacityLiters: '',
      compartments: '',
    });
    expect(v.registrationNo).toBe('LES-1234');
    expect(v.capacityLiters).toBeUndefined();
    expect(v.compartments).toBeUndefined();
  });

  it('refuses the same invoice twice on a trip', () => {
    const base = { organizationId: org, tripDate: '2026-12-03', vehicleId: id };
    expect(tripSchema.safeParse({ ...base, invoiceIds: [id2] }).success).toBe(true);
    expect(tripSchema.safeParse({ ...base, invoiceIds: [id2, id2] }).success).toBe(false);
  });

  it('needs a reason for a failed delivery', () => {
    const base = { organizationId: org, tripId: id, invoiceId: id2 };
    expect(deliverySchema.safeParse({ ...base, status: 'failed' }).success).toBe(false);
    expect(deliverySchema.safeParse({ ...base, status: 'failed', note: 'Closed' }).success).toBe(
      true,
    );
    expect(deliverySchema.safeParse({ ...base, status: 'delivered' }).success).toBe(true);
  });
});
