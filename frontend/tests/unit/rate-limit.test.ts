import { afterEach, describe, expect, it, vi } from 'vitest';
import { __resetRateLimits, rateLimit } from '@/lib/rate-limit';

describe('rateLimit', () => {
  afterEach(() => {
    __resetRateLimits();
    vi.useRealTimers();
  });

  it('blocks after the limit and resets after the window', () => {
    vi.useFakeTimers();
    for (let i = 0; i < 3; i++) expect(rateLimit('k', 3, 1000).ok).toBe(true);
    const blocked = rateLimit('k', 3, 1000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    vi.advanceTimersByTime(1001);
    expect(rateLimit('k', 3, 1000).ok).toBe(true);
  });

  it('isolates keys', () => {
    expect(rateLimit('a', 1, 1000).ok).toBe(true);
    expect(rateLimit('b', 1, 1000).ok).toBe(true);
    expect(rateLimit('a', 1, 1000).ok).toBe(false);
  });
});
