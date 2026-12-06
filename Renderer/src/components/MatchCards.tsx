// The line-ups card (after the intro) and the match stats card (before the
// outro). Same dark look as the intro and outro cards. Sizes are relative to a
// 1080px reference so landscape, square and vertical videos all fit; the
// player list shrinks to fit however many names there are.
import React from 'react';
import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CardBackgroundData, LineupPlayer, LineupsCardData, MatchStatRow, MatchStatsCardData } from '../types/reel';
import { CardBackground, hasCustomBackground } from './CardBackground';
import { cardTeamName, sheetName } from '../lib/lineupNames';
import { readableAccent } from '../lib/cardColours';
import { BadgeImage } from './BadgeImage';
import { safeArea } from '../lib/safeArea';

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

function Badge({ src, size, name, framed = false }: { src?: string; size: number; name?: string; framed?: boolean }) {
  // `framed`: the intro card's circle, so a badge on a white square shows as a clean disc.
  if (src) return framed ? <BadgeImage src={src} size={size} /> : (
    <Img src={src} delayRenderTimeoutInMilliseconds={IMG_TIMEOUT_MS} style={{ width: size, height: size, objectFit: 'contain', flexShrink: 0 }} />
  );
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

/** Card heading: white and bold so it reads on any background, with a short rule in the club colour. */
const CardTitle: React.FC<{ text: string; accent: string; px: (n: number) => number; s: number; style: React.CSSProperties }> = ({ text, accent, px, s, style }) => (
  <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', ...style }}>
    <div style={{ fontSize: px(36), fontWeight: 800, letterSpacing: Math.round(6 * s), color: '#fff', lineHeight: 1 }}>{text}</div>
    <div style={{ marginTop: px(12), width: px(72), height: Math.max(3, px(5)), borderRadius: px(3), background: accent }} />
  </div>
);

const ellipsis: React.CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

/** Starters, then anyone after the first 11 as substitutes. */
export function splitSquad(players: LineupPlayer[]): { starters: LineupPlayer[]; subs: LineupPlayer[] } {
  return { starters: players.slice(0, 11), subs: players.slice(11) };
}

export const LineupsCard: React.FC<LineupsCardData & Teams & { durationFrames: number; background?: CardBackgroundData }> = ({
  home, away, homeTeam = 'Home', awayTeam = 'Away', homeBadgeUrl, awayBadgeUrl, accentColor, durationFrames, background,
}) => {
  const { width, height, px, opacity, fadeUp, s } = useCard(durationFrames);
  const accent = readableAccent(accentColor || ACCENT, background);
  const h = splitSquad(home);
  const a = splitSquad(away);
  const rows = Math.max(h.starters.length, a.starters.length, 1);
  const hasSubs = h.subs.length > 0 || a.subs.length > 0;
  // Landscape puts each badge beside its team name, leaving more height for
  // the names; square and vertical stack them, with a bigger badge on vertical.
  const wide = width >= height * 1.2;
  const badge = wide ? px(120) : height > width * 1.3 ? px(170) : px(120);
  const headerH = wide ? badge : badge + px(14 + 46);
  const pad = { y: px(50), x: px(40) };
  const colW = (width - pad.x * 2 - px(40)) / 2;
  // Space left for the starters after the title, header and subs, in px.
  // Narrow columns (square, vertical) need more lines for the same subs.
  const subsLines = wide ? 3 : 5;
  const subsH = hasSubs ? px(wide ? 140 : 220) : 0;
  const safe = safeArea(width, height);
  const listSpace = height - pad.y * 2 - safe.top - safe.bottom - px(36 + 17 + 28) - headerH - px(18) - subsH;
  const rowH = Math.max(px(30), Math.min(px(84), Math.floor(listSpace / rows)));
  // Names are "A. SURNAME" in capitals; about 15 characters' width must fit the column.
  const font = Math.min(Math.round(rowH * 0.5), Math.round(colW / 15));
  // About a fifth bigger than before, so the subs read on a phone.
  const subsFont = Math.max(px(26), Math.round(font * 0.86));

  const column = (side: 'home' | 'away', team: string, badgeUrl: string | undefined, squad: ReturnType<typeof splitSquad>, delay: number) => (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', ...fadeUp(delay) }}>
      {wide ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: px(22), maxWidth: '100%', height: headerH }}>
          <Badge src={badgeUrl} size={badge} name={team} framed />
          <div style={{ ...ellipsis, minWidth: 0, fontSize: px(40), fontWeight: 800, letterSpacing: px(1), textTransform: 'uppercase' }}>{team}</div>
        </div>
      ) : (
        <>
          <Badge src={badgeUrl} size={badge} name={team} framed />
          <div style={{ ...ellipsis, maxWidth: '100%', marginTop: px(14), fontSize: px(38), fontWeight: 800, letterSpacing: px(1), textTransform: 'uppercase' }}>{team}</div>
        </>
      )}
      <div style={{ width: '100%', maxWidth: Math.min(colW, px(680)), marginTop: px(18) }}>
        {squad.starters.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.35)', fontSize: px(26) }}>Line-up not added</div>
        ) : squad.starters.map((p, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: Math.round(font * 0.6), height: rowH, borderBottom: '1px solid rgba(255,255,255,0.07)', ...fadeUp(delay + 4 + i) }}>
            <span style={{ width: Math.round(font * 1.6), textAlign: 'right', fontSize: font, fontWeight: 800, color: side === 'home' ? accent : 'rgba(255,255,255,0.7)', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{p.number ?? ''}</span>
            <span style={{ ...ellipsis, fontSize: font, fontWeight: 700, textTransform: 'uppercase', letterSpacing: Math.round(font * 0.02) }}>{sheetName(p.name)}</span>
          </div>
        ))}
        {squad.subs.length > 0 && (
          <div style={{ marginTop: px(16), fontSize: subsFont, lineHeight: 1.4, color: 'rgba(255,255,255,0.7)', textTransform: 'uppercase', display: '-webkit-box', WebkitLineClamp: subsLines, WebkitBoxOrient: 'vertical', overflow: 'hidden', ...fadeUp(delay + 18) }}>
            <b style={{ color: '#fff', letterSpacing: px(1) }}>SUBS </b>
            {squad.subs.map((p, i) => (
              // Lines break between subs, never inside one.
              <React.Fragment key={i}>
                <span style={{ whiteSpace: 'nowrap' }}>
                  {p.number ? <b style={{ color: side === 'home' ? accent : '#fff' }}>{p.number}&nbsp;</b> : null}
                  {sheetName(p.name)}
                  {i < squad.subs.length - 1 ? <span style={{ color: 'rgba(255,255,255,0.3)' }}>&nbsp;·</span> : null}
                </span>
                {' '}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <AbsoluteFill style={{ boxSizing: 'border-box', backgroundColor: BG, opacity, fontFamily: FONT, color: '#fff', padding: `${pad.y + safe.top}px ${pad.x}px ${pad.y + safe.bottom}px`, overflow: 'hidden', justifyContent: 'center' }}>
      <Backdrop bg={background} />
      <CardTitle text="LINE-UPS" accent={accent} px={px} s={s} style={fadeUp(0)} />
      <div style={{ position: 'relative', display: 'flex', gap: px(40), marginTop: px(28), minHeight: 0 }}>
        {column('home', cardTeamName(homeTeam), homeBadgeUrl, h, 3)}
        <div style={{ width: 1, background: 'linear-gradient(180deg, transparent, rgba(255,255,255,0.14), transparent)' }} />
        {column('away', cardTeamName(awayTeam), awayBadgeUrl, a, 7)}
      </div>
    </AbsoluteFill>
  );
};

/** Bar lengths (0–1) for a stat: the larger value is full length, the other in proportion. */
export function statBarLengths(home: number, away: number): { home: number; away: number } {
  const max = Math.max(home, away);
  if (!(max > 0)) return { home: 0, away: 0 };
  return { home: Math.max(0, home) / max, away: Math.max(0, away) / max };
}

/** "54%", "12", "4.6 km": whole numbers stay whole, others get one decimal. */
export function formatStat(value: number, unit = ''): string {
  const n = Number.isInteger(value) ? String(value) : value.toFixed(1);
  // "%" sits on the number; words like "km" get a space.
  return /^[a-z]/i.test(unit) ? `${n} ${unit}` : `${n}${unit}`;
}

export const StatsCard: React.FC<MatchStatsCardData & Teams & { durationFrames: number; background?: CardBackgroundData }> = ({
  rows, source, homeTeam = 'Home', awayTeam = 'Away', homeBadgeUrl, awayBadgeUrl, accentColor, durationFrames, background,
}) => {
  const { frame, width, height, px, opacity, fadeUp, s } = useCard(durationFrames);
  const accent = readableAccent(accentColor || ACCENT, background);
  const shown = rows.slice(0, 10);
  const safe = safeArea(width, height);
  const listSpace = height - safe.top - safe.bottom - px(100) - px(220) - (source ? px(40) : 0);
  const rowH = Math.max(px(56), Math.min(px(96), Math.floor(listSpace / Math.max(shown.length, 1))));
  const font = Math.round(Math.min(rowH * 0.42, px(38)));

  const row = (r: MatchStatRow, i: number) => {
    // Bars are relative to the larger value (TV style): the leader's bar is
    // full length, so 8 v 11 reads as 73% v 100%, not a near-equal 42% v 58%.
    const { home: homeBar, away: awayBar } = statBarLengths(r.home, r.away);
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
            <div style={{ width: `${homeBar * 100 * grow}%`, background: accent, opacity: awayLeads ? 0.6 : 1, borderRadius: px(6) }} />
          </div>
          <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-start', background: 'rgba(255,255,255,0.07)', borderRadius: px(6), overflow: 'hidden' }}>
            <div style={{ width: `${awayBar * 100 * grow}%`, background: background?.style === 'colour' ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.75)', opacity: homeLeads ? 0.6 : 1, borderRadius: px(6) }} />
          </div>
        </div>
      </div>
    );
  };

  return (
    <AbsoluteFill style={{ boxSizing: 'border-box', backgroundColor: BG, opacity, fontFamily: FONT, color: '#fff', padding: `${px(50) + safe.top}px ${px(60)}px ${px(50) + safe.bottom}px`, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <Backdrop bg={background} />
      <div style={{ position: 'relative', width: '100%', maxWidth: px(1100), display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <CardTitle text="MATCH STATS" accent={accent} px={px} s={s} style={fadeUp(0)} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: px(24), marginBottom: px(20), ...fadeUp(4) }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: px(16), minWidth: 0, flex: 1 }}>
            <Badge src={homeBadgeUrl} size={px(84)} name={homeTeam} framed />
            <span style={{ ...ellipsis, fontSize: px(32), fontWeight: 800, textTransform: 'uppercase' }}>{cardTeamName(homeTeam)}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: px(16), minWidth: 0, flex: 1 }}>
            <span style={{ ...ellipsis, fontSize: px(32), fontWeight: 800, textTransform: 'uppercase', textAlign: 'right' }}>{cardTeamName(awayTeam)}</span>
            <Badge src={awayBadgeUrl} size={px(84)} name={awayTeam} framed />
          </div>
        </div>
        <div>{shown.map(row)}</div>
        {source ? <div style={{ marginTop: px(24), textAlign: 'center', fontSize: px(20), color: 'rgba(255,255,255,0.35)', ...fadeUp(20) }}>{source}</div> : null}
      </div>
    </AbsoluteFill>
  );
};
