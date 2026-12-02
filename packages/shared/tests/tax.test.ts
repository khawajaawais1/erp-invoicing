import { describe, expect, it } from 'vitest';
import { computeTaxLine, sumTaxLines, type TaxSpec } from '../src/tax';
import fixtures from './fixtures/tax-cases.json';

type Fixture = typeof fixtures;
const specs = fixtures.taxes as unknown as Record<string, TaxSpec>;

/** Resolve tax keys in a fixture input into specs (shared with the pgTAP generator). */
function build(input: Fixture['cases'][number]['input']) {
  return { ...input, taxes: input.taxes.map((k) => specs[k] as TaxSpec) };
}

describe('computeTaxLine — shared fixtures (also run in Postgres)', () => {
  it.each(fixtures.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const r = computeTaxLine(build(c.input));
    expect(r.value).toBe(c.expected.value);
    expect(r.totalAdded).toBe(c.expected.totalAdded);
    expect(r.totalWithheld).toBe(c.expected.totalWithheld);
    expect(r.lineTotal).toBe(c.expected.lineTotal);
    expect(Object.fromEntries(r.taxes.map((t) => [t.code, t.amount]))).toEqual(c.expected.taxes);
    if ('qtyBase' in c.expected) expect(r.qtyBase).toBe(c.expected.qtyBase);
  });
});

describe('computeTaxLine invariants', () => {
  it('inclusive lines always total exactly the price entered', () => {
    for (const price of ['99.99', '100', '117.65', '1', '0.07', '123456.78']) {
      const r = computeTaxLine({
        qty: 1,
        rate: price,
        inclusive: true,
        taxes: [specs.ST18 as TaxSpec, specs.FT4 as TaxSpec],
      });
      expect(r.lineTotal).toBe(Number(price).toFixed(2));
    }
  });

  it('records the base each tax was charged on', () => {
    const r = computeTaxLine({
      qty: 2,
      factor: 200,
      rate: 1000,
      taxes: [specs.ST18 as TaxSpec, specs.PL60 as TaxSpec],
    });
    expect(r.taxes.map((t) => t.base)).toEqual(['2000.00', '400']);
  });

  it('sums lines into document totals by tax', () => {
    const a = computeTaxLine({
      qty: 10,
      rate: 350,
      taxes: [specs.ST18 as TaxSpec, specs.FT4 as TaxSpec],
    });
    const b = computeTaxLine({
      qty: 1000,
      rate: 255,
      taxes: [specs.ST18 as TaxSpec, specs.PL60 as TaxSpec],
    });
    const t = sumTaxLines([a, b]);
    expect(t.value).toBe('258500.00');
    expect(t.totalAdded).toBe('106670.00');
    expect(t.grandTotal).toBe('365170.00');
    expect(t.byTax).toEqual([
      { code: 'ST', name: 'Sales Tax', base: '258500.00', amount: '46530.00' },
      { code: 'FT', name: 'Further Tax', base: '3500.00', amount: '140.00' },
      { code: 'PL', name: 'Petroleum Levy', base: '0.00', amount: '60000.00' },
    ]);
  });
});
