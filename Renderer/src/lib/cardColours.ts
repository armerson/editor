// The club colour as the cards draw it, kept readable on the card's background
// (pure; tested in __tests__/cardColours.test.ts). On a club-colour background
// the club colour would vanish, so white is used; a dark club colour on the
// dark background is lightened until it reads.

import type { CardBackgroundData } from '../types/reel';

const HEX = /^#([0-9a-f]{6})$/i;

function channels(hex: string): [number, number, number] | null {
  const m = hex.match(HEX);
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance of #rrggbb, 0 (black) to 1 (white); null if not #rrggbb. */
export function luminance(hex: string): number | null {
  const c = channels(hex);
  if (!c) return null;
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Mix #rrggbb with white by `t` (0–1). */
export function mixWithWhite(hex: string, t: number): string {
  const c = channels(hex);
  if (!c) return hex;
  return '#' + c.map((v) => Math.round(v + (255 - v) * t).toString(16).padStart(2, '0')).join('');
}

/** The colour for numbers, bars and title rules on a card. */
export function readableAccent(accent: string, background?: CardBackgroundData): string {
  if (background?.style === 'colour') return '#ffffff';
  const lum = luminance(accent);
  if (lum == null || lum >= 0.2) return accent;
  // Lighten in steps until it reads on the near-black card.
  for (let t = 0.15; t <= 0.9; t += 0.15) {
    const mixed = mixWithWhite(accent, t);
    if ((luminance(mixed) ?? 1) >= 0.2) return mixed;
  }
  return mixWithWhite(accent, 0.9);
}

/**
 * The club colour for bars and fills: a dark colour only lightly lifted (it
 * needn't be as light as text to stand out, and stays recognisably the club
 * colour); white on a club-colour background.
 */
export function barAccent(accent: string, background?: CardBackgroundData): string {
  if (background?.style === 'colour') return '#ffffff';
  const lum = luminance(accent);
  if (lum == null || lum >= 0.12) return accent;
  return mixWithWhite(accent, 0.18);
}
