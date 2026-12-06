import { describe, expect, it } from 'vitest';
import { luminance, mixWithWhite, readableAccent } from '../lib/cardColours';

describe('card colours', () => {
  it('measures luminance', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#ffffff')).toBeCloseTo(1);
    expect(luminance('rgba(1,2,3,1)')).toBeNull();
  });

  it('uses white on a club-colour background, where the club colour would vanish', () => {
    expect(readableAccent('#244a9b', { style: 'colour', color: '#244a9b' })).toBe('#ffffff');
  });

  it('lightens a dark club colour on the dark card until it reads, and keeps its hue', () => {
    const out = readableAccent('#244a9b');
    expect(out).not.toBe('#244a9b');
    expect(luminance(out)!).toBeGreaterThanOrEqual(0.2);
    // Still blue: blue channel highest.
    const n = parseInt(out.slice(1), 16);
    expect(n & 255).toBeGreaterThan((n >> 16) & 255);
  });

  it('leaves a bright colour and anything not #rrggbb alone', () => {
    expect(readableAccent('#facc15')).toBe('#facc15');
    expect(readableAccent('rgba(99,102,241,0.9)')).toBe('rgba(99,102,241,0.9)');
    expect(mixWithWhite('#000000', 0.5)).toBe('#808080');
  });
});

describe('badge shape', () => {
  it('cuts a badge on a light square to a circle, shows a cut-out badge whole', async () => {
    const { shapeFromCorners } = await import('../components/BadgeImage');
    const white: [number, number, number, number] = [255, 255, 255, 255];
    const clear: [number, number, number, number] = [0, 0, 0, 0];
    expect(shapeFromCorners([white, white, white, white])).toBe('circle');
    expect(shapeFromCorners([clear, clear, clear, clear])).toBe('free');
    expect(shapeFromCorners([white, clear, white, white])).toBe('free');
    const grey: [number, number, number, number] = [185, 185, 190, 255];
    expect(shapeFromCorners([grey, grey, grey, grey])).toBe('circle');
    expect(shapeFromCorners([white, [30, 60, 150, 255], white, white])).toBe('free');
  });
});

describe('bar colour', () => {
  it('lifts a dark club colour a little (still blue), white on a club-colour card', async () => {
    const { barAccent, luminance } = await import('../lib/cardColours');
    const bar = barAccent('#244a9b');
    expect(bar).not.toBe('#244a9b');
    const n = parseInt(bar.slice(1), 16);
    expect(n & 255).toBeGreaterThan(((n >> 16) & 255) + 60); // clearly blue
    expect(luminance(bar)!).toBeLessThan(0.2); // less washed-out than text colour
    expect(barAccent('#244a9b', { style: 'colour', color: '#244a9b' })).toBe('#ffffff');
    expect(barAccent('#facc15')).toBe('#facc15');
  });
});
