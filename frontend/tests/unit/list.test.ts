import { describe, expect, it } from 'vitest';
import { ilikeTerm, parseListQuery, rangeOf, uuidParam } from '@/lib/list';
import { orgFormat } from '@/lib/format';

describe('list query parsing', () => {
  it('only allows whitelisted sort columns', () => {
    expect(parseListQuery({ sort: 'name' }, ['name', 'sku'], 'sku').sort).toBe('name');
    expect(parseListQuery({ sort: 'organization_id' }, ['name', 'sku'], 'sku').sort).toBe('sku');
    expect(parseListQuery({ sort: ['sku', 'name'] }, ['name', 'sku'], 'name').sort).toBe('sku');
  });

  it('computes PostgREST ranges', () => {
    expect(rangeOf({ page: 1, size: 25 })).toEqual([0, 24]);
    expect(rangeOf({ page: 3, size: 10 })).toEqual([20, 29]);
  });

  it('neutralises PostgREST filter syntax and LIKE wildcards in search terms', () => {
    expect(ilikeTerm('toluene')).toBe('%toluene%');
    expect(ilikeTerm('a,b),name.eq.x')).toBe('%a b  name.eq.x%');
    expect(ilikeTerm('50%_off')).toBe('%50\\%\\_off%');
  });

  it('accepts only UUID filter params', () => {
    expect(uuidParam({ c: '10000000-0000-4000-a000-000000000001' }, 'c')).toBe(
      '10000000-0000-4000-a000-000000000001',
    );
    expect(uuidParam({ c: "1' or 1=1" }, 'c')).toBeUndefined();
  });
});

describe('orgFormat', () => {
  const fmt = orgFormat({ currencyCode: 'PKR', locale: 'en-US', timezone: 'Asia/Karachi' });
  it('formats money, quantities and dates in org settings', () => {
    expect(fmt.amount('1234.565')).toBe('1,234.57');
    expect(fmt.qty('1200.5', 'L')).toBe('1,200.5 L');
    expect(fmt.date('2026-07-01')).toBe('Jul 1, 2026');
    expect(fmt.money(null)).toBe('—');
  });
});
