// The background behind the intro, line-ups, stats and outro cards. Drawn as
// absolute layers inside each card, under its content, and fading with it.
// 'dark' (or nothing set) is left to each card's own original spotlight.
import React from 'react';
import { Img } from 'remotion';
import type { CardBackgroundData } from '../types/reel';

const IMG_TIMEOUT_MS = 90_000;
const layer: React.CSSProperties = { position: 'absolute', inset: 0, pointerEvents: 'none' };

/** `hex` with each channel multiplied by `k` (0–1): darker, same hue. */
export function shade(hex: string, k: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  if (Number.isNaN(n) || full.length !== 6) return '#0a0a0f';
  const ch = (v: number) => Math.round(Math.max(0, Math.min(255, v * k))).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

/** True when a card should draw this background instead of its own dark spotlight. */
export const hasCustomBackground = (bg?: CardBackgroundData): bg is CardBackgroundData =>
  !!bg && ((bg.style === 'colour' && !!bg.color) || (bg.style === 'photo' && !!bg.imageUrl));

export const CardBackground: React.FC<{ bg: CardBackgroundData }> = ({ bg }) => {
  if (bg.style === 'colour' && bg.color) {
    // Darkened so white text and the club-colour accents still stand out.
    return (
      <>
        <div style={{ ...layer, background: `linear-gradient(160deg, ${shade(bg.color, 0.62)} 0%, ${shade(bg.color, 0.32)} 50%, ${shade(bg.color, 0.12)} 100%)` }} />
        <div style={{ ...layer, background: 'radial-gradient(ellipse 70% 55% at 50% 42%, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.03) 45%, transparent 72%)' }} />
        <div style={{ ...layer, background: 'radial-gradient(ellipse 120% 90% at 50% 50%, transparent 55%, rgba(0,0,0,0.45) 100%)' }} />
      </>
    );
  }
  if (bg.style === 'photo' && bg.imageUrl) {
    const dim = bg.dim ?? 0.65;
    return (
      <>
        <Img src={bg.imageUrl} delayRenderTimeoutInMilliseconds={IMG_TIMEOUT_MS} style={{ ...layer, width: '100%', height: '100%', objectFit: 'cover' }} />
        <div style={{ ...layer, background: `rgba(6,8,16,${dim})` }} />
        {/* Heavier at the edges so badges, names and logos read on a busy photo. */}
        <div style={{ ...layer, background: `radial-gradient(ellipse 85% 75% at 50% 48%, transparent 30%, rgba(6,8,16,${Math.min(0.6, dim * 0.6)}) 100%)` }} />
      </>
    );
  }
  return null;
};
