// Three looks: classic (v3 — scorer inside the box, below the score row), broadcast and minimal.
import React from 'react';
import { ScorerLine } from './ScorerLabel';
import { safeArea } from '../lib/safeArea';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import type { ScoreboardOverlayData } from '../types/reel';
import { BroadcastScoreboard, MinimalScoreboard } from './ScoreboardStyles';

type ScoreboardOverlayProps = ScoreboardOverlayData;

export const ScoreboardOverlay: React.FC<ScoreboardOverlayProps> = (props) => {
  if (props.visible === false) return null;
  if (props.style === 'broadcast') return <BroadcastScoreboard {...props} />;
  if (props.style === 'minimal') return <MinimalScoreboard {...props} />;
  return <ClassicScoreboard {...props} />;
};

const ClassicScoreboard: React.FC<ScoreboardOverlayProps> = ({
  visible = true,
  homeTeamName = 'HOME',
  awayTeamName = 'AWAY',
  homeScore = 0,
  awayScore = 0,
  clockOrPeriod = '',
  scorerName,
  scorerSide,
  goalFlash,
}) => {
  const { width, height } = useVideoConfig();
  // Scale relative to 1080p reference so the overlay looks identical
  // proportionally on any preset (landscape / square / vertical).
  const s = Math.min(width, height) / 1080;

  if (!visible) return null;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        justifyContent: 'flex-start',
        alignItems: 'flex-start',
        paddingTop: Math.round(24 * s) + safeArea(width, height).top,
        paddingLeft: Math.round(24 * s),
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: Math.round(6 * s) }}>
        {/* Scoreboard box */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            padding: `${Math.round(14 * s)}px ${Math.round(28 * s)}px`,
            backgroundColor: 'rgba(0,0,0,0.75)',
            borderRadius: Math.round(8 * s),
            fontFamily: 'system-ui, -apple-system, sans-serif',
            color: '#fff',
            fontSize: Math.round(44 * s),
          }}
        >
          {/* Score row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(24 * s) }}>
            <span style={{ fontWeight: 600, minWidth: Math.round(200 * s), textAlign: 'right' }}>
              {homeTeamName}
            </span>
            <span
              style={{
                fontSize: Math.round(56 * s),
                fontWeight: 700,
                minWidth: Math.round(110 * s),
                textAlign: 'center',
              }}
            >
              {homeScore} – {awayScore}
            </span>
            <span style={{ fontWeight: 600, minWidth: Math.round(200 * s), textAlign: 'left' }}>
              {awayTeamName}
            </span>
          </div>

          {/* Clock/period row — separate row below score, matching editor layout */}
          {clockOrPeriod ? (
            <div
              style={{
                marginTop: Math.round(7 * s),
                paddingTop: Math.round(7 * s),
                borderTop: '1px solid rgba(255,255,255,0.2)',
                fontSize: Math.round(36 * s),
                color: 'rgba(255,255,255,0.9)',
                whiteSpace: 'nowrap',
              }}
            >
              {clockOrPeriod}
            </div>
          ) : null}

          {/* Scorer row — aligned under the team that scored */}
          {scorerName ? (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: Math.round(7 * s),
                paddingTop: Math.round(7 * s),
                borderTop: '1px solid rgba(255,255,255,0.2)',
                fontSize: Math.round(36 * s),
                fontFamily: 'system-ui, -apple-system, sans-serif',
                color: '#facc15',
                whiteSpace: 'nowrap',
              }}
            >
              <span>{scorerSide === 'home' ? <ScorerLine name={scorerName} flash={goalFlash} /> : null}</span>
              <span>{scorerSide === 'away' ? <ScorerLine name={scorerName} flash={goalFlash} /> : null}</span>
            </div>
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};
