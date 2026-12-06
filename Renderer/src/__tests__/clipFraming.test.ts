import { describe, expect, it } from 'vitest';
import { cleanFraming, cleanSourceAspect, cropAxis, framingBox, framingObjectPosition } from '../lib/clipFraming';

const WIDE = 16 / 9;
const TALL = 9 / 16;

describe('clip framing', () => {
  it('treats centred or junk framing as none', () => {
    expect(cleanFraming({ x: 0.5, y: 0.5 })).toBeUndefined();
    expect(cleanFraming(null)).toBeUndefined();
    expect(cleanFraming({ x: 0.2 })).toEqual({ x: 0.2, y: 0.5 });
    expect(cleanFraming({ x: 7, y: -1 })).toEqual({ x: 1, y: 0 });
    expect(cleanSourceAspect(1.78)).toBe(1.78);
    expect(cleanSourceAspect(0)).toBeUndefined();
  });

  it('knows which way the reel crops a clip', () => {
    expect(cropAxis(WIDE, TALL)).toBe('x');
    expect(cropAxis(TALL, WIDE)).toBe('y');
    expect(cropAxis(WIDE, WIDE)).toBeNull();
    expect(cropAxis(undefined, TALL)).toBeNull();
  });

  it('slides a wide clip across a 9:16 frame, edge to edge', () => {
    const w = WIDE / TALL; // the clip is this many frames wide
    const left = framingBox({ x: 0, y: 0.5 }, WIDE, TALL)!;
    const right = framingBox({ x: 1, y: 0.5 }, WIDE, TALL)!;
    expect(left).toEqual({ left: '0%', top: '0%', width: `${Math.round(w * 1e4) / 100}%`, height: '100%' });
    expect(parseFloat(right.left) / 100 + w).toBeCloseTo(1, 3); // right edge on the frame's right edge
  });

  it('matches object-position: the crop moves by (clip − frame) × x', () => {
    const b = framingBox({ x: 0.3, y: 0.5 }, WIDE, TALL)!;
    const w = WIDE / TALL;
    expect(parseFloat(b.left) / 100).toBeCloseTo(-(w - 1) * 0.3, 3);
    expect(framingObjectPosition({ x: 0.3, y: 0.5 })).toBe('30% 50%');
  });

  it('slides a tall clip up and down a wide frame, and leaves unknown shapes centred', () => {
    const b = framingBox({ x: 0.5, y: 1 }, TALL, WIDE)!;
    expect(b.left).toBe('0%');
    expect(parseFloat(b.top) / 100 + parseFloat(b.height) / 100).toBeCloseTo(1, 3);
    expect(framingBox({ x: 0.2, y: 0.5 }, undefined, TALL)).toBeUndefined();
  });
});
