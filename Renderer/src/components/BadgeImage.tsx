import React, { useEffect, useState } from 'react';
import { continueRender, delayRender, Img } from 'remotion';

const IMG_TIMEOUT_MS = 90_000;

// Which badges sit on a square (solid, light corners) and so look best cut
// to a circle; cut-out badges (transparent corners, e.g. a shield) are shown
// whole. Decided once per image by looking at its corners.
type Shape = 'circle' | 'free';
const shapes = new Map<string, Shape>();

/**
 * Pure: a badge whose four corners are opaque and all the same colour (white,
 * grey, any solid background) is a crest on a square, best cut to a circle;
 * transparent or mixed corners (a cut-out shield) mean show it whole.
 */
export function shapeFromCorners(corners: Array<[number, number, number, number]>): Shape {
  const solid = corners.every(([, , , a]) => a > 240);
  const [r0, g0, b0] = corners[0]!;
  const same = corners.every(([r, g, b]) => Math.abs(r - r0) < 40 && Math.abs(g - g0) < 40 && Math.abs(b - b0) < 40);
  return solid && same ? 'circle' : 'free';
}

function useBadgeShape(src: string): Shape {
  const [shape, setShape] = useState<Shape | null>(() => shapes.get(src) ?? null);
  useEffect(() => {
    if (shapes.has(src)) { setShape(shapes.get(src)!); return; }
    // Hold the frame until we know, so the render never shows the wrong shape.
    const handle = delayRender(`badge shape ${src.slice(0, 40)}`);
    let done = false;
    const finish = (s: Shape) => { if (done) return; done = true; shapes.set(src, s); setShape(s); continueRender(handle); };
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 32;
        const ctx = c.getContext('2d');
        if (!ctx) return finish('free');
        ctx.drawImage(img, 0, 0, 32, 32);
        const at = (x: number, y: number) => Array.from(ctx.getImageData(x, y, 1, 1).data) as [number, number, number, number];
        finish(shapeFromCorners([at(1, 1), at(30, 1), at(1, 30), at(30, 30)]));
      } catch {
        finish('free'); // can't read it (another site's image): show it whole
      }
    };
    img.onerror = () => finish('free');
    img.src = src;
    return () => { if (!done) { done = true; continueRender(handle); } };
  }, [src]);
  return shape ?? 'free';
}

/**
 * A club badge at `size`: a badge on a square is cut to a circle with a
 * faint ring; a cut-out badge is shown whole with a soft shadow (and `glow`).
 */
export const BadgeImage: React.FC<{ src: string; size: number; glow?: boolean; style?: React.CSSProperties }> = ({ src, size, glow = false, style }) => {
  const shape = useBadgeShape(src);
  const k = size / 300;
  const common: React.CSSProperties = { width: size, height: size, objectFit: 'contain', display: 'block', flexShrink: 0 };
  const look: React.CSSProperties = shape === 'circle'
    ? {
        borderRadius: '50%', background: 'rgba(255,255,255,0.06)',
        boxShadow: `${glow ? `0 0 ${Math.round(56 * k)}px rgba(255,255,255,0.16), ` : ''}0 ${Math.round(10 * k)}px ${Math.round(34 * k)}px rgba(0,0,0,0.55), 0 0 0 ${Math.max(2, Math.round(2.5 * k))}px rgba(255,255,255,0.2)`,
      }
    : {
        filter: `${glow ? `drop-shadow(0 0 ${Math.round(26 * k)}px rgba(255,255,255,0.22)) ` : ''}drop-shadow(0 ${Math.round(10 * k)}px ${Math.round(20 * k)}px rgba(0,0,0,0.55))`,
      };
  return <Img src={src} delayRenderTimeoutInMilliseconds={IMG_TIMEOUT_MS} style={{ ...common, ...look, ...style }} />;
};
