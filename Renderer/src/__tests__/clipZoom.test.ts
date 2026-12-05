import { describe, expect, it } from 'vitest';
import { cleanClipZoom, clipZoomCss, clipZoomScaleAt, clipZoomView, isClipZoomed } from '../lib/clipZoom';

describe('clip zoom', () => {
  it('treats a missing or 1× zoom as no zoom', () => {
    expect(isClipZoomed(undefined)).toBe(false);
    expect(isClipZoomed({ scale: 1, x: 0.5, y: 0.5 })).toBe(false);
    expect(clipZoomCss({ scale: 1, x: 0.2, y: 0.2 })).toBeUndefined();
    expect(cleanClipZoom({ scale: 1, x: 0.5, y: 0.5 })).toBeUndefined();
  });

  it('cleans project values: clamps, drops junk and unknown modes', () => {
    expect(cleanClipZoom({ scale: 9, x: -1, y: 2, mode: 'spin' })).toEqual({ scale: 3, x: 0, y: 1 });
    expect(cleanClipZoom({ scale: 2, x: 0.3, y: 0.6, mode: 'push' })).toEqual({ scale: 2, x: 0.3, y: 0.6, mode: 'push' });
    expect(cleanClipZoom({ scale: '2', x: 0.5, y: 0.5 })).toBeUndefined();
    expect(cleanClipZoom(null)).toBeUndefined();
  });

  it('holds the zoom for the whole clip by default', () => {
    const z = { scale: 2, x: 0.25, y: 0.75 };
    expect(clipZoomCss(z, 0)).toEqual({ transformOrigin: '25% 75%', transform: 'scale(2)' });
    expect(clipZoomCss(z, 1)).toEqual(clipZoomCss(z, 0));
  });

  it('"push" eases in from the full picture to the chosen zoom', () => {
    const z = { scale: 3, x: 0.5, y: 0.5, mode: 'push' as const };
    expect(clipZoomScaleAt(z, 0)).toBe(1);
    expect(clipZoomScaleAt(z, 0.5)).toBeCloseTo(2);
    expect(clipZoomScaleAt(z, 1)).toBe(3);
    expect(clipZoomScaleAt(z, 0.25)).toBeLessThan(1.5);
    expect(clipZoomScaleAt(z, 7)).toBe(3);
  });

  it('the area in shot stays inside the frame', () => {
    for (const [x, y] of [[0, 0], [1, 1], [0.5, 0.5], [0.9, 0.1]]) {
      const v = clipZoomView({ scale: 2.5, x, y });
      expect(v.width).toBeCloseTo(0.4);
      expect(v.left).toBeGreaterThanOrEqual(0);
      expect(v.top).toBeGreaterThanOrEqual(0);
      expect(v.left + v.width).toBeLessThanOrEqual(1 + 1e-9);
      expect(v.top + v.height).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
});
