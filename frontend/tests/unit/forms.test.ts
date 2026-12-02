import { describe, expect, it, vi } from 'vitest';
import { appError } from '@erp/shared';
import { applyServerErrors } from '@/lib/forms';

describe('applyServerErrors', () => {
  it('maps field errors into react-hook-form', () => {
    const setError = vi.fn();
    const applied = applyServerErrors(
      setError,
      appError('VALIDATION', 'bad', { slug: ['taken'], 'address.city': ['x'] }),
    );
    expect(applied).toBe(true);
    expect(setError).toHaveBeenCalledWith('slug', { type: 'server', message: 'taken' });
    expect(setError).toHaveBeenCalledWith('address.city', { type: 'server', message: 'x' });
  });

  it('returns false for non-field errors', () => {
    expect(applyServerErrors(vi.fn(), appError('INTERNAL', 'boom'))).toBe(false);
  });
});
