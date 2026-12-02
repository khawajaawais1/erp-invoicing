// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { sniffImageType } from '@/lib/files';

const blob = (bytes: number[]) => new Blob([new Uint8Array(bytes)]);

describe('sniffImageType', () => {
  it('detects real image signatures', async () => {
    expect(await sniffImageType(blob([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      'image/png',
    );
    expect(await sniffImageType(blob([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(
      await sniffImageType(blob([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])),
    ).toBe('image/webp');
  });

  it('rejects disguised files', async () => {
    expect(await sniffImageType(blob([0x3c, 0x73, 0x76, 0x67]))).toBeNull(); // "<svg"
    expect(await sniffImageType(blob([0x4d, 0x5a]))).toBeNull(); // "MZ" executable
  });
});
