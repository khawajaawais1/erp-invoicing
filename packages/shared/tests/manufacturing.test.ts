import { describe, expect, it } from 'vitest';
import { productionCost, productionOrderSchema, recipeSchema, scaleRecipeQty } from '../src';

const org = '00000000-0000-4000-8000-000000000001';
const a = '00000000-0000-4000-8000-00000000000a';
const b = '00000000-0000-4000-8000-00000000000b';
const kg = '00000000-0000-4000-8000-0000000000c1';
const rec = '00000000-0000-4000-8000-0000000000d1';

describe('scaleRecipeQty (parity with public.recipe_scaled_qty)', () => {
  it.each([
    [2, 10, 20, 5, '4.2'],
    [1, 3, 1, 0, '0.333333'],
    [2.5, 4, 10, 12.5, '7.03125'],
  ])('%s per %s, make %s, %s%% wastage → %s', (q, out, order, w, expected) => {
    expect(scaleRecipeQty(q, out, order, w).toString()).toBe(expected);
  });

  it('defaults to no wastage and refuses a zero output', () => {
    expect(scaleRecipeQty('3', '1', '2').toString()).toBe('6');
    expect(() => scaleRecipeQty(1, 0, 1)).toThrow(RangeError);
  });
});

describe('productionCost (same rounding as public.complete_production)', () => {
  it('adds materials at average cost and extra costs', () => {
    const c = productionCost(
      [
        { qtyBase: '4.2', unitCost: '200' },
        { qtyBase: '2', unitCost: '400' },
        { qtyBase: '20', unitCost: '10' },
      ],
      ['100', '60'],
      '20',
    );
    expect(c.materialCost.toString()).toBe('1840');
    expect(c.extraCost.toString()).toBe('160');
    expect(c.totalCost.toString()).toBe('2000');
    expect(c.unitCost?.toString()).toBe('100');
  });

  it('rounds each line to 4 decimals and the unit cost to 6', () => {
    const c = productionCost([{ qtyBase: '0.333333', unitCost: '10.123456' }], [], '3');
    expect(c.materialCost.toString()).toBe('3.3745');
    expect(c.unitCost?.toString()).toBe('1.124833');
  });

  it('has no unit cost when nothing is produced', () => {
    expect(productionCost([], [], 0).unitCost).toBeNull();
  });
});

describe('recipe and production schemas', () => {
  it('accepts a recipe and defaults wastage to 0', () => {
    const r = recipeSchema.parse({
      organizationId: org,
      productId: b,
      outputQty: '10',
      outputUnitId: kg,
      lines: [{ productId: a, unitId: kg, qty: '2', wastagePct: '' }],
    });
    expect(r.lines[0]?.wastagePct).toBe('0');
  });

  it('refuses duplicate materials and 100% wastage', () => {
    const base = { organizationId: org, productId: b, outputQty: '1', outputUnitId: kg };
    expect(
      recipeSchema.safeParse({
        ...base,
        lines: [
          { productId: a, unitId: kg, qty: '1' },
          { productId: a, unitId: kg, qty: '2' },
        ],
      }).success,
    ).toBe(false);
    expect(
      recipeSchema.safeParse({
        ...base,
        lines: [{ productId: a, unitId: kg, qty: '1', wastagePct: '100' }],
      }).success,
    ).toBe(false);
  });

  it('requires a description for a priced extra cost, and a material quantity', () => {
    const base = {
      organizationId: org,
      recipeId: rec,
      warehouseId: rec,
      docDate: '2026-12-03',
      outputQty: '5',
      outputUnitId: kg,
    };
    expect(productionOrderSchema.safeParse(base).success).toBe(true);
    const r = productionOrderSchema.safeParse({
      ...base,
      costs: [{ description: '', amount: '50' }],
    });
    expect(r.success).toBe(false);
    expect(
      productionOrderSchema.safeParse({
        ...base,
        lines: [{ productId: a, unitId: kg, qty: '0' }],
      }).success,
    ).toBe(false);
  });
});
