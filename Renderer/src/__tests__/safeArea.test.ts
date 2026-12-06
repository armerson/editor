import { describe, expect, it } from 'vitest';
import { safeArea } from '../lib/safeArea';

describe('safe area', () => {
  it('keeps clear of the Reels overlays on 9:16 only', () => {
    expect(safeArea(1080, 1920)).toEqual({ top: 250, bottom: 461 });
    expect(safeArea(1920, 1080)).toEqual({ top: 0, bottom: 0 });
    expect(safeArea(1080, 1080)).toEqual({ top: 0, bottom: 0 });
  });
});
