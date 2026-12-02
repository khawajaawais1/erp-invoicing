import { describe, expect, it } from 'vitest';
import { cancelInvoiceSchema, invoiceSchema, returnNoteSchema } from '../src/schemas';
import { INVOICE_CAPABILITY } from '../src/constants';

const org = '11111111-1111-4111-8111-111111111111';
const id = '22222222-2222-4222-8222-222222222222';
const line = { productId: id, unitId: id, qty: '10', rate: '250.5', discount: '' };

describe('invoiceSchema', () => {
  it('accepts a minimal sale and defaults discount to 0', () => {
    const r = invoiceSchema.parse({
      organizationId: org,
      kind: 'sale',
      partyId: id,
      docDate: '2026-12-02',
      lines: [line],
    });
    expect(r.lines[0]?.discount).toBe('0');
    expect(r.priceIncludesTax).toBe(false);
  });
  it('rejects zero quantity, floats in exponent form and empty lines', () => {
    expect(
      invoiceSchema.safeParse({
        organizationId: org,
        kind: 'sale',
        partyId: id,
        docDate: '2026-12-02',
        lines: [{ ...line, qty: '0' }],
      }).success,
    ).toBe(false);
    expect(
      invoiceSchema.safeParse({
        organizationId: org,
        kind: 'sale',
        partyId: id,
        docDate: '2026-12-02',
        lines: [{ ...line, rate: '1e3' }],
      }).success,
    ).toBe(false);
    expect(
      invoiceSchema.safeParse({
        organizationId: org,
        kind: 'sale',
        partyId: id,
        docDate: '2026-12-02',
        lines: [],
      }).success,
    ).toBe(false);
  });
  it('rejects unknown kinds', () => {
    expect(
      invoiceSchema.safeParse({
        organizationId: org,
        kind: 'refund',
        partyId: id,
        docDate: '2026-12-02',
        lines: [line],
      }).success,
    ).toBe(false);
  });
});

describe('return and cancel schemas', () => {
  it('needs at least one positive return quantity', () => {
    expect(
      returnNoteSchema.safeParse({
        organizationId: org,
        id,
        lines: [{ originalLineId: id, qty: '0' }],
      }).success,
    ).toBe(false);
    expect(
      returnNoteSchema.safeParse({
        organizationId: org,
        id,
        lines: [{ originalLineId: id, qty: '2' }],
      }).success,
    ).toBe(true);
  });
  it('needs a cancellation reason', () => {
    expect(cancelInvoiceSchema.safeParse({ organizationId: org, id, reason: ' ' }).success).toBe(
      false,
    );
    expect(
      cancelInvoiceSchema.safeParse({ organizationId: org, id, reason: 'Wrong customer' }).success,
    ).toBe(true);
  });
});

describe('INVOICE_CAPABILITY', () => {
  it('maps sales-side and purchase-side documents', () => {
    expect(INVOICE_CAPABILITY.credit_note).toBe('sales.write');
    expect(INVOICE_CAPABILITY.debit_note).toBe('purchases.write');
  });
});
