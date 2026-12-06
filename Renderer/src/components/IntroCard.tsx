import React from 'react';
import { AbsoluteFill, Img, useCurrentFrame, interpolate, spring, useVideoConfig } from 'remotion';
import type { CardBackgroundData, IntroCardData } from '../types/reel';
import { readableAccent } from '../lib/cardColours';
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

  return (
    <AbsoluteFill
      style={{
        backgroundColor,
        justifyContent: 'center',
        alignItems: 'center',
        flexDirection: 'column',
        opacity: cardOpacity,
        padding: Math.round(28 * s),
        overflow: 'hidden',
      }}
    >
      {/* Chosen background, or the original radial gradient spotlight */}
      {hasCustomBackground(background) ? (
        <CardBackground bg={background} />
      ) : (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(ellipse 72% 55% at 50% 46%, rgba(99,102,241,0.10) 0%, rgba(59,130,246,0.04) 40%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* ── Team badge row ────────────────────────────────────────────────── */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: Math.round(80 * s),
          marginBottom: Math.round(40 * s),
          width: '100%',
          justifyContent: 'center',
        }}
      >
        {/* Home team */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: Math.round(16 * s),
            width: badgeContainerWidthPx,
          }}
        >
          {effectiveHomeBadge ? (
            <Img
              src={effectiveHomeBadge}
              delayRenderTimeoutInMilliseconds={IMG_TIMEOUT_MS}
              style={{
                width: badgeSizePx,
                height: badgeSizePx,
                objectFit: 'contain',
                borderRadius: '50%',
                boxShadow: '0 8px 32px rgba(0,0,0,0.6), 0 0 0 2.5px rgba(255,255,255,0.12)',
                background: 'rgba(255,255,255,0.03)',
                transform: `scale(${homeBadgeScale})`,
                opacity: homeBadgeOpacity,
                flexShrink: 0,
              }}
            />
          ) : (
            <BadgePlaceholder label="Home" scale={homeBadgeScale} opacity={homeBadgeOpacity} sizePx={badgeSizePx} />
          )}
          {/* Team name: wraps rather than truncates */}
          <span
            style={{
              fontFamily: 'system-ui, -apple-system, sans-serif',
              fontSize: Math.round(52 * s),
              fontWeight: 700,
              color: 'rgba(255,255,255,0.92)',
              textAlign: 'center',
              lineHeight: 1.3,
              letterSpacing: 0.3,
              opacity: homeLabelOpacity,
              transform: `translateY(${homeLabelY}px)`,
              wordBreak: 'break-word',
              overflowWrap: 'anywhere',
            }}
          >
            {homeName}
          </span>
        </div>

        {/* VS + away team: shown when there's an opponent or an away badge. */}
        {showAway && (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                paddingTop: Math.round(165 * s),
                flexShrink: 0,
                opacity: vsOpacity,
              }}
            >
              <span
                style={{
                  fontFamily: 'system-ui, -apple-system, sans-serif',
                  fontSize: Math.round(80 * s),
                  fontWeight: 900,
                  color: 'rgba(255,255,255,0.50)',
                  letterSpacing: Math.round(6 * s),
                  lineHeight: 1,
                }}
              >
                VS
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: Math.round(16 * s),
                width: badgeContainerWidthPx,
              }}
            >
              {effectiveAwayBadge ? (
                <Img
                  src={effectiveAwayBadge}
                  delayRenderTimeoutInMilliseconds={IMG_TIMEOUT_MS}
                  style={{
                    width: badgeSizePx,
                    height: badgeSizePx,
                    objectFit: 'contain',
                    borderRadius: '50%',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.6), 0 0 0 2.5px rgba(255,255,255,0.12)',
                    background: 'rgba(255,255,255,0.03)',
                    transform: `scale(${awayBadgeScale})`,
                    opacity: awayBadgeOpacity,
                    flexShrink: 0,
                  }}
                />
              ) : (
                <BadgePlaceholder label="Away" scale={awayBadgeScale} opacity={awayBadgeOpacity} sizePx={badgeSizePx} />
              )}
              {/* Team name: wraps rather than truncates */}
              <span
                style={{
                  fontFamily: 'system-ui, -apple-system, sans-serif',
                  fontSize: Math.round(52 * s),
                  fontWeight: 700,
                  color: 'rgba(255,255,255,0.92)',
                  textAlign: 'center',
                  lineHeight: 1.3,
                  letterSpacing: 0.3,
                  opacity: awayLabelOpacity,
                  transform: `translateY(${awayLabelY}px)`,
                  wordBreak: 'break-word',
                  overflowWrap: 'anywhere',
                }}
              >
                {awayName}
              </span>
            </div>
          </>
        )}
      </div>

      {/* ── Divider ────────────────────────────────────────────────────────── */}
      <div
        style={{
          width: Math.round(560 * s),
          height: 1,
          background:
            'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.12) 30%, rgba(255,255,255,0.12) 70%, transparent 100%)',
          marginBottom: Math.round(28 * s),
          opacity: dividerOpacity,
          flexShrink: 0,
        }}
      />

      {/* ── Subtitle / metadata block ───────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: Math.round(5 * s),
          textAlign: 'center',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          opacity: subtitleOpacity,
          transform: `translateY(${subtitleY}px)`,
        }}
      >
        {score && (
          <span
            style={{
              fontSize: Math.round(72 * s),
              fontWeight: 800,
              color: '#facc15',
              lineHeight: 1,
              letterSpacing: -1,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {score}
          </span>
        )}
        {/* The competition leads (a cup tie matters), then the date and age
            group on one line, then the label. */}
        {competition && (
          <span
            style={{
              marginTop: Math.round(4 * s),
              padding: `${Math.round(8 * s)}px ${Math.round(24 * s)}px`,
              borderRadius: 999,
              border: `${Math.max(2, Math.round(2.5 * s))}px solid ${readableAccent(accentColor || 'rgba(99,102,241,0.9)', background)}`,
              background: 'rgba(255,255,255,0.06)',
              fontSize: Math.round(30 * s),
              fontWeight: 800,
              letterSpacing: Math.round(3 * s),
              textTransform: 'uppercase',
              color: '#fff',
            }}
          >
            {competition}
          </span>
        )}
        {(matchDate || ageGroup) && (
          <span style={{ marginTop: Math.round(6 * s), fontSize: Math.round(34 * s), fontWeight: 500, color: 'rgba(255,255,255,0.82)' }}>
            {[matchDate, ageGroup].filter(Boolean).join(' · ')}
          </span>
        )}
        <span
          style={{
            fontSize: Math.round(26 * s),
            fontWeight: 800,
            letterSpacing: Math.round(7 * s),
            textTransform: 'uppercase',
            color: background?.style === 'colour' ? 'rgba(255,255,255,0.85)' : 'rgb(129,140,248)',
            marginTop: Math.round(6 * s),
          }}
        >
          Match Highlights
        </span>
      </div>

      {/* Sponsor logo */}
      {sponsorLogoUrl && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: Math.round(6 * s),
            marginTop: Math.round(24 * s),
            opacity: subtitleOpacity,
          }}
        >
          <span style={{ fontFamily: 'system-ui, -apple-system, sans-serif', fontSize: Math.round(18 * s), color: 'rgba(255,255,255,0.20)', letterSpacing: Math.round(2 * s), textTransform: 'uppercase' }}>
            Sponsored by
          </span>
          <Img
            src={sponsorLogoUrl}
            delayRenderTimeoutInMilliseconds={IMG_TIMEOUT_MS}
            style={{ height: Math.round(120 * s), maxWidth: Math.round(480 * s), objectFit: 'contain', opacity: 0.85 }}
          />
        </div>
      )}

    </AbsoluteFill>
  );
};
