import { describe, expect, it } from 'vitest';
import { parseCardBackground, projectJsonToHighlightReelData } from '../data/projectAdapter';
import { hasCustomBackground, shade } from '../components/CardBackground';

describe('card background', () => {
  it('reads a club colour or a photo, and falls back to dark for anything else', () => {
    expect(parseCardBackground({ style: 'colour', color: '#2547c6' })).toEqual({ style: 'colour', color: '#2547c6' });
    expect(parseCardBackground({ style: 'photo', imageUrl: 'data:image/webp;base64,AA', dim: 2 })).toEqual({ style: 'photo', imageUrl: 'data:image/webp;base64,AA', dim: 0.9 });
    expect(parseCardBackground({ style: 'photo', imageUrl: 'https://x/ground.jpg' })?.dim).toBe(0.65);
    expect(parseCardBackground({ style: 'colour', color: 'red; x' })).toBeUndefined();
    expect(parseCardBackground({ style: 'photo', imageUrl: 'javascript:alert(1)' })).toBeUndefined();
    expect(parseCardBackground({ style: 'photo', imageUrl: 'url(x)' })).toBeUndefined();
    expect(parseCardBackground({ style: 'dark' })).toBeUndefined();
    expect(parseCardBackground(undefined)).toBeUndefined();
  });

  it('reaches the reel data, and older projects keep the dark look', () => {
    const base = { clips: [{ id: 'a', src: 'https://x/a.mp4', trimStart: 0, trimEnd: 5 }] };
    expect(projectJsonToHighlightReelData({ ...base, cardBackground: { style: 'colour', color: '#123456' } }).cardBackground).toEqual({ style: 'colour', color: '#123456' });
    expect(projectJsonToHighlightReelData(base).cardBackground).toBeUndefined();
    expect(hasCustomBackground(undefined)).toBe(false);
    expect(hasCustomBackground({ style: 'photo' })).toBe(false);
  });

  it('darkens a colour without changing its hue', () => {
    expect(shade('#ff8000', 0.5)).toBe('#804000');
    expect(shade('#fff', 0)).toBe('#000000');
    expect(shade('nope', 0.5)).toBe('#0a0a0f');
  });
});
