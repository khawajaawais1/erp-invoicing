import { describe, expect, it } from 'vitest';
import { buildImportPreview, normaliseHeader } from '../src/import';
import { toCsv } from '../src/csv';

const lookups = {
  units: new Set(['l', 'kg', 'drum', 'bag']),
  hsCodes: new Set(['2902.3000']),
  existingSkus: new Set(['tol-001']),
};

describe('import headers', () => {
  it.each([
    ['Product Name', 'name'],
    ['Item Code', 'sku'],
    ['UOM', 'base_unit'],
    ['Cost Price', 'purchase_rate'],
    ['HS Code', 'hs_code'],
    ['Opening Stock', 'opening_qty'],
    ['Whatever', null],
  ])('%s → %s', (h, col) => {
    expect(normaliseHeader(h)).toBe(col);
  });
});

describe('buildImportPreview', () => {
  it('validates rows and marks create vs update', () => {
    const p = buildImportPreview(
      [
        {
          'Item Code': 'TOL-001',
          'Product Name': 'Toluene',
          UOM: 'L',
          'Sale Price': 'Rs. 1,350',
          'HS Code': '2902.3000',
          Notes: 'x',
        },
        {
          'Item Code': 'NEW-1',
          'Product Name': 'New',
          UOM: 'barrel',
          'Sale Price': 'abc',
          'HS Code': '9999.9999',
        },
        { 'Item Code': 'new-1', 'Product Name': 'Dup', UOM: 'kg', 'Sale Price': '1' },
      ],
      lookups,
    );
    expect(p.unknownHeaders).toEqual(['Notes']);
    expect(p.missingRequired).toEqual([]);
    expect(p.rows[0]?.action).toBe('update');
    expect(p.rows[0]?.data.sale_rate).toBe('1350');
    expect(p.rows[0]?.errors).toEqual([]);
    expect(p.rows[1]?.errors).toEqual([
      'Unknown unit "barrel"',
      'HS code 9999.9999 is not in your HS code list',
      'sale rate must be a positive number',
    ]);
    expect(p.rows[2]?.errors).toContain('Duplicate SKU (also on row 2)');
    expect(p.validCount).toBe(1);
    expect(p.errorCount).toBe(2);
  });

  it('reports missing required columns', () => {
    expect(buildImportPreview([{ Name: 'x' }], lookups).missingRequired).toEqual([
      'sku',
      'base_unit',
    ]);
  });

  it('requires a factor with a packaging unit', () => {
    const p = buildImportPreview([{ sku: 'A', name: 'A', unit: 'L', packaging: 'drum' }], lookups);
    expect(p.rows[0]?.errors).toContain('Pack factor is required with a packaging unit');
  });
});

describe('toCsv', () => {
  it('quotes, escapes and neutralises formulas', () => {
    const csv = toCsv(
      ['a', 'b'],
      [
        ['x,y', 'say "hi"'],
        ['=SUM(A1)', -5],
        [null, '@cmd'],
      ],
    );
    expect(csv).toBe('﻿a,b\r\n"x,y","say ""hi"""\r\n\'=SUM(A1),-5\r\n,\'@cmd\r\n');
  });
});
