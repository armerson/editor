// The broadcast and minimal scoreboard looks. Sizes are relative to a 1080px
// reference (the shorter side), like the classic box, so landscape, square and
// vertical videos all look the same proportionally. Used by the editor preview
// and both renderers, so what the coach sees is what gets made.
import React from 'react';
import { ScorerLine } from './ScorerLabel';
import { BadgeImage } from './BadgeImage';
import { safeArea } from '../lib/safeArea';
import { readableAccent } from '../lib/cardColours';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import type { ScoreboardOverlayData } from '../types/reel';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const DEFAULT_ACCENT = '#facc15';

/** Black or white, whichever reads better on `hex`. */
export function textOn(hex: string): '#000' | '#fff' {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  if (Number.isNaN(n) || full.length !== 6) return '#000';
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast against black vs white; pick the higher.
  return (lum + 0.05) / 0.05 >= 1.05 / (lum + 0.05) ? '#000' : '#fff';
}

const useScale = () => {
  const { width, height } = useVideoConfig();
  return Math.min(width, height) / 1080;
};

/** Extra room above the scoreboard on 9:16, below the app's own controls. */
const useTopOffset = () => {
  const { width, height } = useVideoConfig();
  return safeArea(width, height).top;
};

const ellipsis: React.CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

/** TV-style bar: badges, names, the score on the club colour, clock chip, scorer tab. */
export const BroadcastScoreboard: React.FC<ScoreboardOverlayData> = ({
  homeTeamName = 'HOME',
  awayTeamName = 'AWAY',
  homeScore = 0,
  awayScore = 0,
  clockOrPeriod = '',
  scorerName,
  scorerSide,
  goalFlash,
  accentColor,
  homeBadgeUrl,
  awayBadgeUrl,
}) => {
  const s = useScale();
  const topOffset = useTopOffset();
  const px = (n: number) => Math.round(n * s);
  const accent = accentColor || DEFAULT_ACCENT;
  const onAccent = textOn(accent);
  const barH = px(64);

  const team = (name: string, badge: string | undefined, side: 'home' | 'away') => (
    <div
      style={{
        display: 'flex',
        flexDirection: side === 'home' ? 'row' : 'row-reverse',
        alignItems: 'center',
        gap: px(12),
        padding: `0 ${px(18)}px`,
        height: barH,
        background: 'linear-gradient(180deg, #1f2937 0%, #0b1120 100%)',
      }}
    >
      {badge ? (
        <BadgeImage src={badge} size={px(44)} />
      ) : null}
      <span style={{ ...ellipsis, maxWidth: px(300), fontSize: px(32), fontWeight: 800, letterSpacing: px(1.5), textTransform: 'uppercase' }}>
        {name}
      </span>
    </div>
  );

  return (
    <AbsoluteFill style={{ boxSizing: 'border-box', pointerEvents: 'none', justifyContent: 'flex-start', alignItems: 'flex-start', padding: px(28), paddingTop: px(28) + topOffset }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: scorerSide === 'away' ? 'flex-end' : 'flex-start', fontFamily: FONT, color: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'stretch', boxShadow: `0 ${px(6)}px ${px(18)}px rgba(0,0,0,0.45)`, borderRadius: px(6), overflow: 'hidden' }}>
          {clockOrPeriod ? (
            <div style={{ display: 'flex', alignItems: 'center', padding: `0 ${px(16)}px`, background: '#000', fontSize: px(28), fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {clockOrPeriod}
            </div>
          ) : null}
          {team(homeTeamName, homeBadgeUrl, 'home')}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: px(120),
              padding: `0 ${px(16)}px`,
              background: accent,
              color: onAccent,
              fontSize: px(40),
              fontWeight: 900,
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
            }}
          >
            {homeScore}
            <span style={{ opacity: 0.6, margin: `0 ${px(10)}px` }}>–</span>
            {awayScore}
          </div>
          {team(awayTeamName, awayBadgeUrl, 'away')}
        </div>
        {scorerName ? (
          <div
            style={{
              marginTop: px(6),
              padding: `${px(8)}px ${px(18)}px`,
              background: 'rgba(11,17,32,0.92)',
              borderLeft: scorerSide === 'away' ? undefined : `${px(6)}px solid ${accent}`,
              borderRight: scorerSide === 'away' ? `${px(6)}px solid ${accent}` : undefined,
              borderRadius: px(4),
              fontSize: px(28),
              fontWeight: 700,
              ...ellipsis,
              maxWidth: px(560),
            }}
          >
            <ScorerLine name={scorerName} flash={goalFlash} />
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

/** A small pill: names, score and clock on one line; covers as little of the pitch as possible. */
export const MinimalScoreboard: React.FC<ScoreboardOverlayData> = ({
  homeTeamName = 'HOME',
  awayTeamName = 'AWAY',
  homeScore = 0,
  awayScore = 0,
  clockOrPeriod = '',
  scorerName,
  goalFlash,
  accentColor,
}) => {
  const s = useScale();
  const topOffset = useTopOffset();
  const px = (n: number) => Math.round(n * s);
  const accent = accentColor || DEFAULT_ACCENT;
  const name = (n: string) => <span style={{ ...ellipsis, maxWidth: px(220), fontWeight: 600 }}>{n}</span>;

  return (
    <AbsoluteFill style={{ boxSizing: 'border-box', pointerEvents: 'none', justifyContent: 'flex-start', alignItems: 'flex-start', padding: px(22), paddingTop: px(22) + topOffset }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: px(6), fontFamily: FONT, color: '#fff' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: px(12),
            padding: `${px(8)}px ${px(18)}px`,
            background: 'rgba(0,0,0,0.55)',
            borderRadius: px(999),
            fontSize: px(28),
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ width: px(10), height: px(10), borderRadius: '50%', background: accent, flexShrink: 0 }} />
          {name(homeTeamName)}
          <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
            {homeScore}–{awayScore}
          </span>
          {name(awayTeamName)}
          {clockOrPeriod ? <span style={{ opacity: 0.75, fontVariantNumeric: 'tabular-nums' }}>· {clockOrPeriod}</span> : null}
        </div>
        {scorerName ? (
          <div style={{ padding: `${px(5)}px ${px(16)}px`, background: 'rgba(0,0,0,0.55)', borderRadius: px(999), fontSize: px(24), color: readableAccent(accent), ...ellipsis, maxWidth: px(520) }}>
            <ScorerLine name={scorerName} flash={goalFlash} />
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
