import { describe, expect, it } from 'vitest';
import { autoAllocate, paymentSchema } from '../src/schemas';

const org = '11111111-1111-4111-8111-111111111111';
const id = '22222222-2222-4222-8222-222222222222';
const base = {
  organizationId: org,
  direction: 'receipt',
  partyId: id,
  paymentDate: '2026-12-02',
} as const;

describe('paymentSchema', () => {
  it('needs a positive amount (cash or tax withheld)', () => {
    expect(paymentSchema.safeParse({ ...base, amount: '' }).success).toBe(false);
    expect(paymentSchema.safeParse({ ...base, amount: '', withheldAmount: '180' }).success).toBe(
      true,
    );
  });
  it('refuses allocations above the payment', () => {
    const r = paymentSchema.safeParse({
      ...base,
      amount: '1000',
      allocations: [{ invoiceId: id, amount: '1000.01' }],
    });
    expect(r.success).toBe(false);
  });
  it('counts tax withheld toward what can be allocated', () => {
    const r = paymentSchema.safeParse({
      ...base,
      amount: '2000',
      withheldAmount: '180',
      allocations: [{ invoiceId: id, amount: '2180' }],
    });
    expect(r.success).toBe(true);
  });
  it('rejects more than 2 decimals', () => {
    expect(paymentSchema.safeParse({ ...base, amount: '10.005' }).success).toBe(false);
  });
});

describe('autoAllocate', () => {
  it('pays the oldest invoices first and leaves the rest on account', () => {
    expect(
      autoAllocate('1500', [
        { id: 'a', balance: 1180 },
        { id: 'b', balance: '2360.00' },
        { id: 'c', balance: 50 },
      ]),
    ).toEqual({
      a: '1180.00',
      b: '320.00',
      c: '',
    });
    expect(
      autoAllocate('100.10', [
        { id: 'a', balance: '0.1' },
        { id: 'b', balance: 500 },
      ]),
    ).toEqual({ a: '0.10', b: '100.00' });
  });
});
