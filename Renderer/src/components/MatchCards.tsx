// The line-ups card (after the intro) and the match stats card (before the
// outro). Same dark look as the intro and outro cards. Sizes are relative to a
// 1080px reference so landscape, square and vertical videos all fit; the
// player list shrinks to fit however many names there are.
import React from 'react';
import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CardBackgroundData, LineupPlayer, LineupsCardData, MatchStatRow, MatchStatsCardData } from '../types/reel';
import { CardBackground, hasCustomBackground } from './CardBackground';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const BG = '#0a0a0f';
const ACCENT = '#facc15';
const FADE = 12;
const IMG_TIMEOUT_MS = 90_000;

type Teams = {
  homeTeam?: string;
  awayTeam?: string;
  homeBadgeUrl?: string;
  awayBadgeUrl?: string;
  /** Club colour; your team's bars and numbers use it. */
  accentColor?: string;
};

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

function useCard(durationFrames: number) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const s = Math.min(width, height) / 1080;
  const opacity = Math.min(
    interpolate(frame, [0, FADE], [0, 1], clamp),
    interpolate(frame, [Math.max(0, durationFrames - FADE), durationFrames], [1, 0], clamp),
  );
  const fadeUp = (start: number): React.CSSProperties => ({
    opacity: interpolate(frame, [start, start + 10], [0, 1], clamp),
    transform: `translateY(${interpolate(frame, [start, start + 10], [12, 0], clamp)}px)`,
  });
  return { frame, width, height, s, px: (n: number) => Math.round(n * s), opacity, fadeUp };
}

function Badge({ src, size, name }: { src?: string; size: number; name?: string }) {
  if (src) return <Img src={src} delayRenderTimeoutInMilliseconds={IMG_TIMEOUT_MS} style={{ width: size, height: size, objectFit: 'contain', flexShrink: 0 }} />;
  const initials = (name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: Math.round(size / 2.8), fontWeight: 800, color: 'rgba(255,255,255,0.55)', flexShrink: 0 }}>
      {initials || '?'}
    </div>
  );
}

const Backdrop: React.FC<{ bg?: CardBackgroundData }> = ({ bg }) =>
  hasCustomBackground(bg) ? (
    <CardBackground bg={bg} />
  ) : (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 72% 55% at 50% 46%, rgba(99,102,241,0.10) 0%, rgba(59,130,246,0.04) 40%, transparent 70%)' }} />
  );

const ellipsis: React.CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

/** Starters, then anyone after the first 11 as substitutes. */
export function splitSquad(players: LineupPlayer[]): { starters: LineupPlayer[]; subs: LineupPlayer[] } {
  return { starters: players.slice(0, 11), subs: players.slice(11) };
}

export const LineupsCard: React.FC<LineupsCardData & Teams & { durationFrames: number; background?: CardBackgroundData }> = ({
  home, away, homeFormation, awayFormation, homeTeam = 'Home', awayTeam = 'Away', homeBadgeUrl, awayBadgeUrl, accentColor, durationFrames, background,
}) => {
  const { height, px, opacity, fadeUp, s } = useCard(durationFrames);
  const accent = accentColor || ACCENT;
  const h = splitSquad(home);
  const a = splitSquad(away);
  const rows = Math.max(h.starters.length, a.starters.length, 1);
  const hasSubs = h.subs.length > 0 || a.subs.length > 0;
  // Space left for the starters after the header (and subs line), in px.
  // Padding (100) and the header (title, badge, name, formation: ~300) come off the top; subs need ~110.
  const listSpace = height - px(100) - px(300) - (hasSubs ? px(110) : 0);
  const rowH = Math.max(px(30), Math.min(px(62), Math.floor(listSpace / rows)));
  const font = Math.round(rowH * 0.5);

  const column = (side: 'home' | 'away', team: string, badge: string | undefined, formation: string | undefined, squad: ReturnType<typeof splitSquad>, delay: number) => (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', ...fadeUp(delay) }}>
      <Badge src={badge} size={px(110)} name={team} />
      <div style={{ ...ellipsis, maxWidth: '100%', marginTop: px(14), fontSize: px(38), fontWeight: 800, letterSpacing: px(1), textTransform: 'uppercase' }}>{team}</div>
      <div style={{ height: px(34), marginTop: px(4), fontSize: px(26), color: 'rgba(255,255,255,0.5)', fontVariantNumeric: 'tabular-nums' }}>{formation ?? ''}</div>
      <div style={{ width: '100%', maxWidth: px(560), marginTop: px(14) }}>
        {squad.starters.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.35)', fontSize: px(26) }}>Line-up not added</div>
        ) : squad.starters.map((p, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: px(16), height: rowH, borderBottom: '1px solid rgba(255,255,255,0.07)', ...fadeUp(delay + 4 + i) }}>
            <span style={{ width: Math.round(font * 2.1), textAlign: 'right', fontSize: font, fontWeight: 800, color: side === 'home' ? accent : 'rgba(255,255,255,0.7)', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{p.number ?? ''}</span>
            <span style={{ ...ellipsis, fontSize: font, fontWeight: 600 }}>{p.name}</span>
          </div>
        ))}
        {squad.subs.length > 0 && (
          <div style={{ marginTop: px(14), fontSize: Math.round(px(22)), lineHeight: 1.35, color: 'rgba(255,255,255,0.55)', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', ...fadeUp(delay + 18) }}>
            <b style={{ color: 'rgba(255,255,255,0.75)' }}>Subs: </b>
            {squad.subs.map((p) => (p.number ? `${p.number} ${p.name}` : p.name)).join(', ')}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <AbsoluteFill style={{ boxSizing: 'border-box', backgroundColor: BG, opacity, fontFamily: FONT, color: '#fff', padding: `${px(50)}px ${px(40)}px`, overflow: 'hidden', justifyContent: 'center' }}>
      <Backdrop bg={background} />
      <div style={{ position: 'relative', textAlign: 'center', fontSize: px(26), fontWeight: 800, letterSpacing: Math.round(8 * s), color: accent, ...fadeUp(0) }}>LINE-UPS</div>
      <div style={{ position: 'relative', display: 'flex', gap: px(40), marginTop: px(24), minHeight: 0 }}>
        {column('home', homeTeam, homeBadgeUrl, homeFormation, h, 3)}
        <div style={{ width: 1, background: 'linear-gradient(180deg, transparent, rgba(255,255,255,0.14), transparent)' }} />
        {column('away', awayTeam, awayBadgeUrl, awayFormation, a, 7)}
      </div>
    </AbsoluteFill>
  );
};

/** "54%", "12", "4.6 km": whole numbers stay whole, others get one decimal. */
export function formatStat(value: number, unit = ''): string {
  const n = Number.isInteger(value) ? String(value) : value.toFixed(1);
  // "%" sits on the number; words like "km" get a space.
  return /^[a-z]/i.test(unit) ? `${n} ${unit}` : `${n}${unit}`;
}

export const StatsCard: React.FC<MatchStatsCardData & Teams & { durationFrames: number; background?: CardBackgroundData }> = ({
  rows, source, homeTeam = 'Home', awayTeam = 'Away', homeBadgeUrl, awayBadgeUrl, accentColor, durationFrames, background,
}) => {
  const { frame, height, px, opacity, fadeUp, s } = useCard(durationFrames);
  const accent = accentColor || ACCENT;
  const shown = rows.slice(0, 10);
  const listSpace = height - px(100) - px(220) - (source ? px(40) : 0);
  const rowH = Math.max(px(56), Math.min(px(96), Math.floor(listSpace / Math.max(shown.length, 1))));
  const font = Math.round(Math.min(rowH * 0.42, px(38)));

  const row = (r: MatchStatRow, i: number) => {
    const total = r.home + r.away;
    const share = total > 0 ? r.home / total : 0.5;
    const grow = interpolate(frame, [14 + i * 3, 30 + i * 3], [0, 1], clamp);
    const homeLeads = r.home > r.away;
    const awayLeads = r.away > r.home;
    return (
      <div key={i} style={{ height: rowH, display: 'flex', flexDirection: 'column', justifyContent: 'center', ...fadeUp(10 + i * 3) }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', fontSize: font, fontVariantNumeric: 'tabular-nums' }}>
          <span style={{ fontWeight: 800, color: homeLeads ? '#fff' : 'rgba(255,255,255,0.75)', minWidth: px(120) }}>{formatStat(r.home, r.unit)}</span>
          <span style={{ ...ellipsis, fontSize: Math.round(font * 0.72), fontWeight: 600, letterSpacing: Math.round(1.5 * s), textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>{r.label}</span>
          <span style={{ fontWeight: 800, color: awayLeads ? '#fff' : 'rgba(255,255,255,0.75)', minWidth: px(120), textAlign: 'right' }}>{formatStat(r.away, r.unit)}</span>
        </div>
        <div style={{ display: 'flex', gap: px(6), height: px(10), marginTop: px(8) }}>
          <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', background: 'rgba(255,255,255,0.07)', borderRadius: px(6), overflow: 'hidden' }}>
            <div style={{ width: `${share * 100 * grow}%`, background: accent, borderRadius: px(6) }} />
          </div>
          <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-start', background: 'rgba(255,255,255,0.07)', borderRadius: px(6), overflow: 'hidden' }}>
            <div style={{ width: `${(1 - share) * 100 * grow}%`, background: 'rgba(255,255,255,0.75)', borderRadius: px(6) }} />
          </div>
        </div>
      </div>
    );
  };

  return (
    <AbsoluteFill style={{ boxSizing: 'border-box', backgroundColor: BG, opacity, fontFamily: FONT, color: '#fff', padding: `${px(50)}px ${px(60)}px`, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <Backdrop bg={background} />
      <div style={{ position: 'relative', width: '100%', maxWidth: px(1100), display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ textAlign: 'center', fontSize: px(26), fontWeight: 800, letterSpacing: Math.round(8 * s), color: accent, ...fadeUp(0) }}>MATCH STATS</div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: px(24), marginBottom: px(20), ...fadeUp(4) }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: px(16), minWidth: 0, flex: 1 }}>
            <Badge src={homeBadgeUrl} size={px(84)} name={homeTeam} />
            <span style={{ ...ellipsis, fontSize: px(32), fontWeight: 800, textTransform: 'uppercase' }}>{homeTeam}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: px(16), minWidth: 0, flex: 1 }}>
            <span style={{ ...ellipsis, fontSize: px(32), fontWeight: 800, textTransform: 'uppercase', textAlign: 'right' }}>{awayTeam}</span>
            <Badge src={awayBadgeUrl} size={px(84)} name={awayTeam} />
          </div>
        </div>
        <div>{shown.map(row)}</div>
        {source ? <div style={{ marginTop: px(24), textAlign: 'center', fontSize: px(20), color: 'rgba(255,255,255,0.35)', ...fadeUp(20) }}>{source}</div> : null}
      </div>
    </AbsoluteFill>
  );
};
