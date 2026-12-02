import { describe, expect, it } from 'vitest';
import {
  amountInWords,
  buildFbrPayload,
  integerInWordsSouthAsian,
  parseFbrResponse,
  type FbrInvoiceInput,
} from '../src';

describe('amountInWords (lakh/crore)', () => {
  it('uses the South-Asian system for PKR', () => {
    expect(amountInWords('165200', 'PKR')).toBe(
      'Rupees One Lakh Sixty-Five Thousand Two Hundred Only',
    );
    expect(amountInWords('12345678.5', 'PKR')).toBe(
      'Rupees One Crore Twenty-Three Lakh Forty-Five Thousand Six Hundred Seventy-Eight and Fifty Paisa Only',
    );
    expect(amountInWords('0.05', 'PKR')).toBe('Rupees Zero and Five Paisa Only');
    expect(amountInWords('1000000000', 'PKR')).toBe('Rupees One Arab Only');
  });
  it('rounds half-up to paisa', () => {
    expect(amountInWords('99.995', 'PKR')).toBe('Rupees One Hundred Only');
  });
  it('uses millions for other currencies', () => {
    expect(amountInWords('1250000', 'USD')).toBe(
      'Dollars One Million Two Hundred Fifty Thousand Only',
    );
  });
  it('handles very large values exactly', () => {
    expect(integerInWordsSouthAsian(123456789012345n)).toBe(
      'Twelve Hundred Thirty-Four Kharab Fifty-Six Arab Seventy-Eight Crore Ninety Lakh Twelve Thousand Three Hundred Forty-Five'.replace(
        'Twelve Hundred Thirty-Four',
        'One Thousand Two Hundred Thirty-Four',
      ),
    );
  });
});

const line0: FbrInvoiceInput['lines'][number] = {
  hsCode: '2815.1100',
  description: 'Caustic soda',
  hsUom: null,
  baseUnitCode: 'kg',
  qtyBase: '100',
  value: '16500',
  discount: '0',
  taxes: [{ code: 'ST', kind: 'percentage', treatment: 'added', rate: '18', amount: '2970' }],
};

const base: FbrInvoiceInput = {
  kind: 'sale',
  number: 'INV-2027-000001',
  docDate: '2026-12-02',
  seller: { ntnCnic: '1234567-8', name: 'Al-Noor', province: 'PUNJAB', address: 'Lahore' },
  buyer: {
    ntnCnic: '2345678-1',
    name: 'Paktex',
    province: 'PUNJAB',
    address: 'Lahore',
    registered: true,
  },
  scenarioId: 'SN001',
  lines: [
    {
      hsCode: '2815.1100',
      description: 'Caustic soda',
      hsUom: null,
      baseUnitCode: 'kg',
      qtyBase: '100',
      value: '16500',
      discount: '0',
      taxes: [{ code: 'ST', kind: 'percentage', treatment: 'added', rate: '18', amount: '2970' }],
    },
  ],
};

describe('buildFbrPayload', () => {
  it('maps a registered B2B sale', () => {
    const { payload, problems } = buildFbrPayload(base);
    expect(problems).toEqual([]);
    expect(payload).toMatchObject({
      invoiceType: 'Sale Invoice',
      sellerNTNCNIC: '12345678',
      buyerNTNCNIC: '23456781',
      buyerRegistrationType: 'Registered',
      scenarioId: 'SN001',
    });
    expect(payload.items[0]).toMatchObject({
      rate: '18%',
      uoM: 'KG',
      quantity: 100,
      valueSalesExcludingST: 16500,
      salesTaxApplicable: 2970,
      totalValues: 19470,
      furtherTax: 0,
      saleType: 'Goods at standard rate (default)',
    });
  });
  it('adds further tax for unregistered buyers and excludes levies from the FBR total', () => {
    const { payload } = buildFbrPayload({
      ...base,
      buyer: { ...base.buyer, ntnCnic: null, registered: false },
      lines: [
        {
          ...line0,
          value: '1000',
          taxes: [
            { code: 'ST', kind: 'percentage', treatment: 'added', rate: '18', amount: '180' },
            { code: 'FT', kind: 'percentage', treatment: 'added', rate: '4', amount: '40' },
            { code: 'PL', kind: 'per_unit', treatment: 'added', rate: null, amount: '7000' },
          ],
        },
      ],
    });
    expect(payload.buyerRegistrationType).toBe('Unregistered');
    expect(payload.items[0]).toMatchObject({ furtherTax: 40, totalValues: 1220 });
  });
  it('reports a credit note as an FBR debit note and lists what is missing', () => {
    const { payload, problems } = buildFbrPayload({
      ...base,
      kind: 'credit_note',
      originalFbrNumber: null,
      seller: { ...base.seller, province: null },
      lines: [{ ...line0, hsCode: null, baseUnitCode: 'drum' }],
    });
    expect(payload.invoiceType).toBe('Debit Note');
    expect(problems.join('\n')).toMatch(/province/);
    expect(problems.join('\n')).toMatch(/HS code/);
    expect(problems.join('\n')).toMatch(/unit of measure/);
    expect(problems.join('\n')).toMatch(/original invoice/);
  });
});

describe('parseFbrResponse', () => {
  it('accepts a valid response', () => {
    expect(
      parseFbrResponse({
        invoiceNumber: '1234567DI1234567890123',
        dated: 'x',
        validationResponse: {
          statusCode: '00',
          status: 'Valid',
          error: '',
          invoiceStatuses: [{ itemSNo: '1', statusCode: '00' }],
        },
      }),
    ).toEqual({ ok: true, fbrInvoiceNumber: '1234567DI1234567890123', errors: [] });
  });
  it('catches item-level errors under a top-level 00', () => {
    const r = parseFbrResponse({
      validationResponse: {
        statusCode: '00',
        invoiceStatuses: [
          { itemSNo: '1', statusCode: '01', errorCode: '0052', error: 'Invalid HS code' },
        ],
      },
    });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toBe('Item 1: [0052] Invalid HS code');
  });
  it('reports a top-level rejection', () => {
    expect(
      parseFbrResponse({
        validationResponse: { statusCode: '01', errorCode: '0401', error: 'Unauthorized seller' },
      }).errors,
    ).toEqual(['[0401] Unauthorized seller']);
  });
});
