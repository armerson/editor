import React from 'react';
import { cardTeamName } from '../lib/lineupNames';
import { BadgeImage } from './BadgeImage';
import { safeArea } from '../lib/safeArea';
import { AbsoluteFill, Easing, Img, useCurrentFrame, interpolate, spring, useVideoConfig } from 'remotion';
import type { CardBackgroundData, OutroCardData } from '../types/reel';
import { CardBackground, hasCustomBackground } from './CardBackground';

const IMG_TIMEOUT_MS = 90_000;
const FADE_FRAMES = 15;

type OutroCardProps = OutroCardData & {
  durationFrames: number;
  fps?: number;
  homeTeam?: string;
  opponent?: string;
  homeBadgeUrl?: string;
  awayBadgeUrl?: string;
  /** Small "Made with QuickCut" line at the bottom (clubs can turn it off). */
  credit?: boolean;
  /** Background shared with the other cards (default: dark). */
  background?: CardBackgroundData;
  /** Club colour (the scoreboard's). */
  accentColor?: string;
  /** Goalscorers under each team, e.g. "J. Calvert ×2". */
  homeScorers?: string[];
  awayScorers?: string[];
};

/** #rrggbb mixed towards black by `t` (0–1). */
function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [16, 8, 0].map((sh) => Math.round(((n >> sh) & 255) * (1 - t)).toString(16).padStart(2, '0')).join('');
}

// Broadcast look, matching the intro: club-colour panel on a diagonal,
// "FULL TIME" tag, the score on a slanted block between the badges with each
// side's scorers underneath, and an "Official partners" band.
export const OutroCard: React.FC<OutroCardProps> = ({
  finalScore,
  sponsorLogoUrls = [],
  durationFrames,
  fps = 30,
  homeTeam,
  opponent,
  homeBadgeUrl,
  awayBadgeUrl,
  credit = false,
  background,
  accentColor,
  homeScorers = [],
  awayScorers = [],
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const s = Math.min(width, height) / 1080;
  const tall = height > width * 1.3;
  const clamp = { extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const };
  const ease = { ...clamp, easing: Easing.out(Easing.cubic) };
  const opacity = Math.min(
    interpolate(frame, [0, FADE_FRAMES], [0, 1], clamp),
    interpolate(frame, [Math.max(0, durationFrames - FADE_FRAMES), durationFrames], [1, 0], clamp),
  );
  const pop = (delay: number) => spring({ frame: Math.max(0, frame - delay), fps, config: { damping: 14, stiffness: 170, mass: 0.8 } });
  const fade = (a: number, b: number) => interpolate(frame, [a, b], [0, 1], clamp);
  const slideIn = interpolate(frame, [0, 16], [1, 0], ease);

  const accent = accentColor && /^#[0-9a-f]{6}$/i.test(accentColor) ? accentColor : '#3b4fd8';
  const deep = shade(accent, 0.45);
  const photo = background?.style === 'photo' && hasCustomBackground(background);
  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const logos = sponsorLogoUrls.filter(Boolean);
  const n = logos.length;
  const logoH = Math.round((n <= 3 ? 130 : n <= 5 ? 104 : 84) * s * (tall ? 1.25 : 1));

  const badge = Math.round((tall ? 220 : 200) * s);
  // Tall: the score sits above the teams, so each team gets half the width.
  const colW = Math.round(tall ? (width - 120 * s) / 2 : Math.min(420 * s, (width - 520 * s) / 2));
  const safe = safeArea(width, height);
  const nameSize = (name: string) => {
    const longest = Math.max(4, ...name.split(/\s+/).map((w) => w.length));
    return Math.round(Math.min((tall ? 44 : 38) * s, colW / (longest * 0.86)));
  };

  const team = (name: string, url: string | undefined, scorers: string[], delay: number) => {
    const p = pop(delay);
    return (
      <div style={{ width: colW, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: Math.round(14 * s), flexShrink: 0 }}>
        <div style={{ transform: `scale(${0.6 + 0.4 * p})`, opacity: Math.min(1, p * 1.4) }}>
          {url ? <BadgeImage src={url} size={badge} glow /> : <div style={{ width: badge, height: badge }} />}
        </div>
        <span style={{ fontSize: nameSize(name), fontWeight: 900, textTransform: 'uppercase', letterSpacing: Math.round(1 * s), color: '#fff', textAlign: 'center', lineHeight: 1.05, textShadow: '0 4px 16px rgba(0,0,0,0.5)', opacity: fade(14, 24) }}>{name}</span>
        {scorers.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: Math.round(4 * s), opacity: fade(22, 32) }}>
            {scorers.slice(0, 6).map((sc) => (
              <span key={sc} style={{ fontSize: Math.round((tall ? 30 : 24) * s), fontWeight: 600, color: 'rgba(255,255,255,0.88)', whiteSpace: 'nowrap' }}>
                <span style={{ marginRight: '0.35em' }}>⚽</span>{sc}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  const scorePop = pop(12);
  const home = cardTeamName(homeTeam);
  const away = cardTeamName(opponent);

  return (
    <AbsoluteFill style={{ backgroundColor: '#070b14', opacity, overflow: 'hidden', fontFamily: font, color: '#fff' }}>
      {photo ? <CardBackground bg={background} /> : null}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 75% 80% at 60% 45%, #172036 0%, #0a0f1c 55%, #05070d 100%)', opacity: photo ? 0.72 : 1 }} />
      <div style={tall ? {
        position: 'absolute', left: '-10%', right: '-10%', top: '-20%', height: '45%',
        background: `linear-gradient(180deg, ${deep} 0%, ${accent} 100%)`, opacity: photo ? 0.85 : 1,
        transform: `translateY(${-slideIn * 100}%) skewY(-8deg)`, transformOrigin: 'bottom left',
        borderBottom: `${Math.max(4, Math.round(8 * s))}px solid rgba(255,255,255,0.9)`,
      } : {
        position: 'absolute', top: '-10%', bottom: '-10%', left: '-30%', width: '44%',
        background: `linear-gradient(120deg, ${deep} 0%, ${accent} 80%)`, opacity: photo ? 0.85 : 1,
        transform: `translateX(${-slideIn * 100}%) skewX(-12deg)`, transformOrigin: 'top right',
        borderRight: `${Math.max(4, Math.round(8 * s))}px solid rgba(255,255,255,0.9)`,
      }} />
      <AbsoluteFill style={{ background: 'repeating-linear-gradient(115deg, rgba(255,255,255,0.025) 0 2px, transparent 2px 14px)' }} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 85% 85% at 50% 50%, transparent 55%, rgba(0,0,0,0.55) 100%)' }} />

      <AbsoluteFill style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: tall ? 'space-evenly' : 'space-between', padding: `${Math.round((tall ? 30 : 48) * s) + safe.top}px ${Math.round(40 * s)}px ${Math.round((credit ? 70 : 44) * s) + safe.bottom}px` }}>
        {/* FULL TIME tag */}
        <div style={{ transform: 'skewX(-12deg)', background: 'rgba(7,11,20,0.9)', padding: `${Math.round(12 * s)}px ${Math.round(30 * s)}px`, boxShadow: '0 8px 24px rgba(0,0,0,0.4)', borderBottom: `${Math.max(3, Math.round(4 * s))}px solid ${accent}`, opacity: fade(2, 12) }}>
          <span style={{ display: 'block', transform: 'skewX(12deg)', fontSize: Math.round(28 * s), fontWeight: 800, letterSpacing: Math.round(10 * s), textTransform: 'uppercase', paddingLeft: Math.round(10 * s) }}>Full Time</span>
        </div>

        {/* Teams and score (tall: score above the teams) */}
        {(() => {
          const scoreBlock = (
            <div style={{ alignSelf: tall ? 'center' : 'flex-start', marginTop: tall ? 0 : Math.round(badge / 2 - 80 * s), transform: `scale(${1.4 - 0.4 * scorePop})`, opacity: Math.min(1, scorePop * 1.5) }}>
              {finalScore ? (
                <div style={{ transform: 'skewX(-12deg)', background: `linear-gradient(135deg, ${accent}, ${deep})`, padding: `${Math.round(10 * s)}px ${Math.round(36 * s)}px`, boxShadow: '0 14px 40px rgba(0,0,0,0.55)', border: `${Math.max(2, Math.round(3 * s))}px solid rgba(255,255,255,0.85)` }}>
                  <span style={{ display: 'block', transform: 'skewX(12deg)', fontSize: Math.round((tall ? 150 : 130) * s), fontWeight: 900, lineHeight: 1.05, letterSpacing: -2, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', textShadow: '0 6px 20px rgba(0,0,0,0.35)' }}>{finalScore}</span>
                </div>
              ) : (
                <span style={{ fontSize: Math.round(110 * s), fontWeight: 900, fontStyle: 'italic' }}>VS</span>
              )}
            </div>
          );
          return tall ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: Math.round(40 * s), width: '100%' }}>
              {scoreBlock}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', gap: Math.round(20 * s), width: '100%' }}>
                {team(home, homeBadgeUrl, homeScorers, 4)}
                {team(away, awayBadgeUrl, awayScorers, 8)}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', gap: Math.round(24 * s), width: '100%' }}>
              {team(home, homeBadgeUrl, homeScorers, 4)}
              {scoreBlock}
              {team(away, awayBadgeUrl, awayScorers, 8)}
            </div>
          );
        })()}

        {/* Official partners */}
        {n > 0 ? (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: Math.round(16 * s) }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(18 * s), opacity: fade(24, 34) }}>
              <span style={{ width: Math.round(60 * s), height: 2, background: 'rgba(255,255,255,0.35)' }} />
              <span style={{ fontSize: Math.round(22 * s), fontWeight: 800, letterSpacing: Math.round(8 * s), textTransform: 'uppercase', color: 'rgba(255,255,255,0.8)' }}>Official Partners</span>
              <span style={{ width: Math.round(60 * s), height: 2, background: 'rgba(255,255,255,0.35)' }} />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: `${Math.round(20 * s)}px ${Math.round(52 * s)}px`, maxWidth: Math.min(width - 80 * s, 1700 * s) }}>
              {logos.map((url, i) => (
                <Img key={i} src={url} delayRenderTimeoutInMilliseconds={IMG_TIMEOUT_MS} style={{
                  height: logoH, maxWidth: Math.round(logoH * 2.8), objectFit: 'contain',
                  opacity: fade(28 + i * 3, 38 + i * 3), transform: `translateY(${(1 - fade(28 + i * 3, 38 + i * 3)) * 14}px)`,
                }} />
              ))}
            </div>
          </div>
        ) : <div />}
      </AbsoluteFill>

      {credit && (
        <div style={{ position: 'absolute', bottom: Math.round(24 * s) + safe.bottom, left: 0, right: 0, textAlign: 'center', fontSize: Math.round(20 * s), letterSpacing: Math.round(2 * s), color: 'rgba(255,255,255,0.4)' }}>
          Made with QuickCut
        </div>
      )}
    </AbsoluteFill>
  );
};
