import React from 'react';
import { AbsoluteFill, Easing, Img, useCurrentFrame, interpolate, spring, useVideoConfig } from 'remotion';
import type { CardBackgroundData, IntroCardData } from '../types/reel';
import { readableAccent } from '../lib/cardColours';
import { cardTeamName } from '../lib/lineupNames';
import { BadgeImage } from './BadgeImage';
import { CardBackground, hasCustomBackground } from './CardBackground';

/** Frames for overall card fade-in / fade-out — dissolves into first clip. */
const TRANSITION_FRAMES = 15;

/**
 * Per-component delayRender timeout for <Img> badge loading.
 * Overrides the global 30 s default without requiring a Studio or server restart.
 * Badge images hosted on Firebase Storage can take several seconds on first fetch.
 */
const IMG_TIMEOUT_MS = 90_000

type IntroCardProps = IntroCardData & {
  /** Club colour (the scoreboard's): outlines the competition label. */
  accentColor?: string;
  /** Total duration of the intro in frames — used to time the fade-out. */
  durationFrames: number;
  /**
   * Frames per second of the composition — passed as a prop rather than
   * read via useVideoConfig() to keep the component purely data-driven and
   * avoid any extra hook invocation overhead in the renderer.
   * Defaults to 30 when not provided (backward-compatible).
   */
  fps?: number;
  /** Background shared with the other cards (default: dark). */
  background?: CardBackgroundData;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** #rrggbb mixed towards black by `t` (0–1). */
function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [16, 8, 0].map((sh) => Math.round(((n >> sh) & 255) * (1 - t)).toString(16).padStart(2, '0')).join('');
}

function easeOpacity(frame: number, from: number, to: number): number {
  return interpolate(frame, [from, to], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
}

function easeTranslate(frame: number, from: number, to: number, distance = 10): number {
  return interpolate(frame, [from, to], [distance, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
}

// ─── Badge placeholder ────────────────────────────────────────────────────────

function BadgePlaceholder({
  label,
  scale,
  opacity,
  sizePx,
}: {
  label: string;
  scale: number;
  opacity: number;
  sizePx: number;
}) {
  return (
    <div
      style={{
        width: sizePx,
        height: sizePx,
        borderRadius: '50%',
        border: '2px dashed rgba(255,255,255,0.15)',
        background: 'rgba(255,255,255,0.04)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transform: `scale(${scale})`,
        opacity,
        flexShrink: 0,
      }}
    >
      <span style={{ fontFamily: 'system-ui, -apple-system, sans-serif', fontSize: Math.round(sizePx / 10), color: 'rgba(255,255,255,0.3)' }}>
        {label}
      </span>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export const IntroCard: React.FC<IntroCardProps> = ({
  title,
  subtitle,
  homeBadgeUrl,
  awayBadgeUrl,
  imageUrl,
  backgroundColor = '#0a0a0f',
  durationFrames,
  fps: fpsProp = 30,
  opponent: opponentProp,
  score: scoreProp,
  matchDate: matchDateProp,
  ageGroup: ageGroupProp,
  competition,
  sponsorLogoUrl,
  background,
  accentColor,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  // Scale relative to 1080p so the intro looks proportionally identical
  // across landscape (1920×1080), square (1080×1080) and vertical (1080×1920).
  const s = Math.min(width, height) / 1080;
  // Each side is 560 wide at 1080p, but on a 1080-wide frame (square, vertical)
  // two of those plus "VS", the gaps and padding don't fit, so cap each side at
  // half of what's left. Landscape is unchanged.
  const sideWidth = Math.min(560 * s, Math.max(200 * s, (width - 330 * s) / 2));
  const badgeContainerWidthPx = Math.round(sideWidth);
  const badgeSizePx = Math.round((sideWidth * 480) / 560);

  // ── Overall card fade-in/out ───────────────────────────────────────────────
  const cardOpacity = interpolate(
    frame,
    [0, TRANSITION_FRAMES, Math.max(TRANSITION_FRAMES, durationFrames - TRANSITION_FRAMES), durationFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  // ── Per-element entrance animations (relative to card appearing) ──────────
  // At 30fps, 1.2 s = 36 frames. We start counting from TRANSITION_FRAMES when
  // the card is fully visible.
  const animFrame = Math.max(0, frame - TRANSITION_FRAMES);

  // Badges: spring scale (0.72 → 1) with slight stagger
  const homeBadgeScale = spring({
    frame: animFrame,
    fps: fpsProp,
    config: { damping: 18, stiffness: 160, mass: 0.9 },
    from: 0.72,
    to: 1,
  });
  const awayBadgeScale = spring({
    frame: Math.max(0, animFrame - 3),   // 3-frame stagger at 30fps ≈ 0.1 s
    fps: fpsProp,
    config: { damping: 18, stiffness: 160, mass: 0.9 },
    from: 0.72,
    to: 1,
  });

  // Opacity for badges (fade in faster than scale settles)
  const homeBadgeOpacity = easeOpacity(animFrame, 0, 10);
  const awayBadgeOpacity = easeOpacity(animFrame, 3, 13);

  // VS: fade in around frame 10-18
  const vsOpacity = easeOpacity(animFrame, 10, 18);

  // Team labels: fade-up around frame 12-22
  const homeLabelOpacity = easeOpacity(animFrame, 12, 22);
  const homeLabelY = easeTranslate(animFrame, 12, 22, 8);
  const awayLabelOpacity = easeOpacity(animFrame, 14, 24);
  const awayLabelY = easeTranslate(animFrame, 14, 24, 8);

  // Divider: fade in frame 18-24
  const dividerOpacity = easeOpacity(animFrame, 18, 24);

  // Subtitle block: fade-up frame 22-32
  const subtitleOpacity = easeOpacity(animFrame, 22, 34);
  const subtitleY = easeTranslate(animFrame, 22, 34, 10);

  // ── Badge URL resolution ───────────────────────────────────────────────────
  const effectiveHomeBadge = homeBadgeUrl || imageUrl || null;
  const effectiveAwayBadge = awayBadgeUrl || null;
  const hasBothBadges = Boolean(effectiveHomeBadge && effectiveAwayBadge);

  // In dual-badge mode: title = home team name.
  // Prefer individual fields passed directly; fall back to parsing subtitle for
  // backward compatibility with older renders that only set subtitle.
  const homeName = title;
  const subtitleParts = subtitle ? subtitle.split(' · ') : [];
  const awayName = opponentProp ?? (hasBothBadges ? subtitleParts[0] ?? '' : '');
  // Home v away whenever there's an opponent (a placeholder stands in for a missing badge).
  const showAway = hasBothBadges || awayName.trim() !== '';

  let score: string;
  let matchDate: string;
  let ageGroup: string;

  if (opponentProp !== undefined) {
    // Individual fields provided — use them directly (no subtitle parsing)
    score = scoreProp ?? '';
    matchDate = matchDateProp ?? '';
    ageGroup = ageGroupProp ?? '';
  } else {
    // Legacy: parse from subtitle string
    const metaLine = hasBothBadges ? subtitleParts.slice(1).join(' · ') : subtitle ?? '';
    const metaParts = metaLine.split(' · ');
    score = metaParts[0] ?? '';
    matchDate = metaParts[1] ?? '';
    ageGroup = metaParts[2] ?? '';
  }

  // ── Broadcast look ────────────────────────────────────────────────────────
  // A club-colour panel cut on a diagonal (skewed, not clip-path, so the
  // device video maker draws it), badges with a glow, a bold VS, a header and
  // a lower-third bar. Landscape and square split left/right; vertical splits
  // top/bottom.
  const accent = accentColor && /^#[0-9a-f]{6}$/i.test(accentColor) ? accentColor : '#3b4fd8';
  const deep = shade(accent, 0.45);
  const tall = height > width * 1.3;
  const photo = background?.style === 'photo' && hasCustomBackground(background);
  const ease = { extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const, easing: Easing.out(Easing.cubic) };
  const slideIn = interpolate(animFrame, [0, 16], [1, 0], ease);
  const pop = (delay: number) => spring({ frame: Math.max(0, animFrame - delay), fps: fpsProp, config: { damping: 14, stiffness: 170, mass: 0.8 } });
  const homePop = pop(6);
  const awayPop = pop(10);
  const vsPop = pop(16);
  const headerIn = easeOpacity(animFrame, 4, 16);
  const namesIn = easeOpacity(animFrame, 16, 28);
  const barIn = interpolate(animFrame, [22, 36], [1, 0], ease);
  const sweep = interpolate(animFrame, [12, 70], [-60, 260], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const badgeSize = Math.round(tall ? 400 * s : Math.min(380 * s, (width - 360 * s) / 2 * 0.82));
  // Names fit their column: the longest word must fit on one line.
  // Each team's column: what's left beside the VS (side by side), or most of the width (stacked).
  const columnPx = tall ? width * 0.9 : (width - 120 * s - 240 * s) / 2;
  const fitName = (name: string) => {
    const longest = Math.max(4, ...name.split(/\s+/).map((w) => w.length));
    return Math.round(Math.min((tall ? 50 : 48) * s, columnPx / (longest * 0.88)));
  };
  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  const badge = (url: string | null, name: string, popAmount: number) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: Math.round(22 * s), width: Math.round(columnPx), flexShrink: 0 }}>
      <div style={{ transform: `scale(${0.6 + 0.4 * popAmount})`, opacity: Math.min(1, popAmount * 1.4) }}>
        {url ? (
          <BadgeImage src={url} size={badgeSize} glow />
        ) : (
          <BadgePlaceholder label={name || 'Away'} scale={1} opacity={1} sizePx={badgeSize} />
        )}
      </div>
      <span style={{
        fontFamily: font, fontSize: fitName(name), fontWeight: 900, letterSpacing: Math.round(1.5 * s), textTransform: 'uppercase', color: '#fff',
        textAlign: 'center', lineHeight: 1.05, textShadow: '0 4px 18px rgba(0,0,0,0.55)', opacity: namesIn,
        maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
      }}>{name}</span>
    </div>
  );

  const meta = [matchDate, ageGroup].filter(Boolean).join(' · ');
  const skew = tall ? 0 : -12;

  return (
    <AbsoluteFill style={{ backgroundColor: '#070b14', opacity: cardOpacity, overflow: 'hidden', fontFamily: font }}>
      {photo ? <CardBackground bg={background} /> : null}

      {/* Opponent side: a dark gradient. */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 70% 80% at 75% 50%, #172036 0%, #0a0f1c 55%, #05070d 100%)', opacity: photo ? 0.72 : 1 }} />

      {/* Club-colour panel on a diagonal, sliding in. */}
      <div style={tall ? {
        position: 'absolute', left: '-10%', right: '-10%', top: '-20%', height: '72%',
        background: `linear-gradient(180deg, ${deep} 0%, ${accent} 100%)`, opacity: photo ? 0.85 : 1,
        transform: `translateY(${-slideIn * 100}%) skewY(-8deg)`, transformOrigin: 'bottom left',
        borderBottom: `${Math.max(4, Math.round(8 * s))}px solid rgba(255,255,255,0.9)`,
      } : {
        position: 'absolute', top: '-10%', bottom: '-10%', left: '-30%', width: '81%',
        background: `linear-gradient(120deg, ${deep} 0%, ${accent} 75%)`, opacity: photo ? 0.85 : 1,
        transform: `translateX(${-slideIn * 100}%) skewX(${skew}deg)`, transformOrigin: 'top right',
        borderRight: `${Math.max(4, Math.round(8 * s))}px solid rgba(255,255,255,0.9)`,
      }} />

      {/* Fine diagonal texture and a light sweep, for depth. */}
      <AbsoluteFill style={{ background: 'repeating-linear-gradient(115deg, rgba(255,255,255,0.025) 0 2px, transparent 2px 14px)' }} />
      <div style={{ position: 'absolute', top: '-20%', bottom: '-20%', left: `${sweep}%`, width: '18%', transform: 'skewX(-12deg)',
        background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.10), transparent)' }} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 85% 85% at 50% 50%, transparent 55%, rgba(0,0,0,0.55) 100%)' }} />

      {/* Header */}
      {/* Header on a dark tag, so the diagonal passes behind it */}
      <div style={{ position: 'absolute', top: Math.round((tall ? 110 : 50) * s), left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: headerIn }}>
        <div style={{ transform: `skewX(${skew}deg)`, background: 'rgba(7,11,20,0.9)', padding: `${Math.round(12 * s)}px ${Math.round(30 * s)}px`, boxShadow: '0 8px 24px rgba(0,0,0,0.4)', borderBottom: `${Math.max(3, Math.round(4 * s))}px solid ${accent}` }}>
          <span style={{ display: 'block', transform: `skewX(${-skew}deg)`, fontSize: Math.round(28 * s), fontWeight: 800, letterSpacing: Math.round(10 * s), color: '#fff', textTransform: 'uppercase', paddingLeft: Math.round(10 * s) }}>Match Highlights</span>
        </div>
      </div>

      {/* Badges, VS */}
      <AbsoluteFill style={{ display: 'flex', flexDirection: tall ? 'column' : 'row', alignItems: 'center', justifyContent: showAway ? 'space-evenly' : 'center',
        padding: tall ? `${Math.round(220 * s)}px ${Math.round(40 * s)}px ${Math.round(240 * s)}px` : `${Math.round(120 * s)}px ${Math.round(60 * s)}px ${Math.round(150 * s)}px` }}>
        {badge(effectiveHomeBadge, cardTeamName(homeName), homePop)}
        {showAway ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `scale(${1.5 - 0.5 * vsPop})`, opacity: Math.min(1, vsPop * 1.5) }}>
            <span style={{ fontSize: Math.round(150 * s), fontWeight: 900, fontStyle: 'italic', color: '#fff', lineHeight: 1, letterSpacing: -2, textShadow: `0 ${Math.round(8 * s)}px ${Math.round(30 * s)}px rgba(0,0,0,0.6)` }}>VS</span>
            {score ? <span style={{ marginTop: Math.round(10 * s), fontSize: Math.round(72 * s), fontWeight: 900, color: '#facc15', fontVariantNumeric: 'tabular-nums' }}>{score}</span> : null}
          </div>
        ) : null}
        {showAway ? badge(effectiveAwayBadge, cardTeamName(awayName), awayPop) : null}
      </AbsoluteFill>

      {/* Lower-third: competition and date */}
      {(competition || meta) && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: Math.round((tall ? 130 : 56) * s), display: 'flex', justifyContent: 'center',
          transform: `translateY(${barIn * 160}%)`, opacity: 1 - barIn }}>
          <div style={{ display: 'flex', alignItems: 'stretch', transform: 'skewX(-12deg)', boxShadow: '0 10px 30px rgba(0,0,0,0.45)', maxWidth: '92%' }}>
            {competition ? (
              <div style={{ background: '#fff', color: deep, padding: `${Math.round(14 * s)}px ${Math.round(30 * s)}px`, display: 'flex', alignItems: 'center' }}>
                <span style={{ transform: 'skewX(12deg)', fontSize: Math.round(30 * s), fontWeight: 900, letterSpacing: Math.round(2.5 * s), textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{competition}</span>
              </div>
            ) : null}
            {meta ? (
              <div style={{ background: accent, color: '#fff', padding: `${Math.round(14 * s)}px ${Math.round(30 * s)}px`, display: 'flex', alignItems: 'center', }}>
                <span style={{ transform: 'skewX(12deg)', fontSize: Math.round(28 * s), fontWeight: 700, whiteSpace: 'nowrap' }}>{meta}</span>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Sponsor: bottom right (above the bar on vertical) */}
      {sponsorLogoUrl && (
        <div style={{ position: 'absolute', right: Math.round(40 * s), bottom: Math.round((tall ? 240 : 40) * s), display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: Math.round(6 * s), opacity: namesIn }}>
          <span style={{ fontSize: Math.round(16 * s), color: 'rgba(255,255,255,0.55)', letterSpacing: Math.round(2 * s), textTransform: 'uppercase' }}>Sponsored by</span>
          <Img src={sponsorLogoUrl} delayRenderTimeoutInMilliseconds={IMG_TIMEOUT_MS} style={{ height: Math.round(70 * s), maxWidth: Math.round(260 * s), objectFit: 'contain' }} />
        </div>
      )}
    </AbsoluteFill>
  );
};
