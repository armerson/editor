import React from 'react';
import { AbsoluteFill, OffthreadVideo, useCurrentFrame, useVideoConfig, interpolate } from 'remotion';
import { Video as BrowserVideo } from '@remotion/media';
import type { ClipData } from '../types/reel';
import { clipZoomBox } from '../lib/clipZoom';
import { clipVolumeAt } from '../lib/clipAudio';
import { framingBox } from '../lib/clipFraming';
import { GLOW_UP_FILTER } from '../lib/glowUp';

/** Number of frames for fade-in at clip start and fade-out at clip end. */
const TRANSITION_FRAMES = 15; // 0.5 s at 30 fps

/**
 * Per-component delayRender timeout for OffthreadVideo frame extraction.
 *
 * This prop-level timeout overrides both the global remotion.config.ts setting
 * AND the global window.remotion_puppeteerTimeout injected at render time, so
 * it takes effect immediately without restarting the Studio or the render server.
 *
 * 90 s gives FFmpeg enough headroom to decode a frame from a remote storage URL
 * (Firebase / S3) on first access, which requires downloading the video range
 * before the specific frame can be extracted.
 */
const OFFTHREAD_VIDEO_TIMEOUT_MS = 90_000
/** Same headroom when rendering on the user's device (phones, large Veo files). */
const BROWSER_MEDIA_TIMEOUT_MS = 120_000

type ClipSegmentProps = ClipData & {
  /** Brighter, richer picture (lib/glowUp.ts). */
  glowUp?: boolean;
  /** FPS for frame-based trim */
  fps: number;
  /** Total duration of this clip in frames — used to time the fade-out. */
  durationFrames: number;
  /** If true, play the clip's original audio track (global setting). Default false. */
  clipAudioOn?: boolean;
  /** "browser" when rendering on the user's device (see HighlightReelData.mediaMode). */
  mediaMode?: 'server' | 'browser';
};

/**
 * Renders a single clip with trimStart/trimEnd support.
 * Fades in over the first TRANSITION_FRAMES and out over the last TRANSITION_FRAMES
 * so consecutive clips dissolve through black rather than hard-cutting.
 */
export const ClipSegment: React.FC<ClipSegmentProps> = ({
  src,
  trimStart = 0,
  trimEnd,
  fps,
  durationFrames,
  clipAudioOn = false,
  muteAudio = false,
  mediaMode = 'server',
  playbackRate = 1,
  replayOf,
  zoom,
  volume,
  mutedMoments,
  framing,
  sourceAspect,
  glowUp = false,
}) => {
  const frame = useCurrentFrame();
  const { width: frameW, height: frameH } = useVideoConfig();
  const trimBeforeFrames = Math.round(trimStart * fps);
  const trimAfterFrames = trimEnd != null ? Math.round(trimEnd * fps) : undefined;

  // Fade in at start, fade out at end.
  const opacity = interpolate(
    frame,
    [0, TRANSITION_FRAMES, Math.max(TRANSITION_FRAMES, durationFrames - TRANSITION_FRAMES), durationFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  // ── Safe fallback for missing/empty src ───────────────────────────────────
  // Passing an empty or undefined src to OffthreadVideo causes the compositor
  // to stall waiting for a video that can never load, which eventually triggers
  // a SIGKILL or a 90-second timeout that aborts the entire render.
  // Render a silent black placeholder instead so the reel can still complete.
  if (!src || !src.trim()) {
    console.error(
      `[ClipSegment] frame ${frame}: src is empty — rendering black placeholder. ` +
      `Ensure every clip has a valid video URL before rendering.`
    )
    return (
      <AbsoluteFill
        style={{
          backgroundColor: '#000',
          opacity,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span
          style={{
            fontFamily: 'system-ui, sans-serif',
            fontSize: 24,
            color: 'rgba(255,255,255,0.3)',
          }}
        >
          Missing video
        </span>
      </AbsoluteFill>
    );
  }

  // A clip is muted if the per-clip flag is set OR the global clipAudioOn is false.
  const isMuted = !clipAudioOn || muteAudio;
  // The clip's level and silenced moments. Remotion counts `f` from where the
  // video starts in the reel, so the time in the clip's video is
  // trimStart + f / fps × playbackRate.
  const volumeProp = volume !== undefined || mutedMoments?.length
    ? (f: number) => clipVolumeAt(volume, mutedMoments, trimStart + (f / fps) * playbackRate)
    : undefined;

  // Zoom enlarges and shifts the video only; the REPLAY badge stays put.
  const zoomBox = clipZoomBox(zoom, durationFrames > 1 ? frame / (durationFrames - 1) : 1);
  // Framing: the clip at its own shape, slid so the chosen part is in shot
  // (the video makers centre a cropped clip and can't be told otherwise).
  const frameBox = framingBox(framing, sourceAspect, frameW / frameH);
  const placed = (video: React.ReactNode) =>
    frameBox ? <div style={{ position: 'absolute', ...frameBox }}>{video}</div> : video;
  const zoomLayer = (video: React.ReactNode) =>
    zoomBox || frameBox ? (
      <AbsoluteFill style={{ overflow: 'hidden' }}>
        {zoomBox ? <div style={{ position: 'absolute', ...zoomBox }}>{placed(video)}</div> : placed(video)}
      </AbsoluteFill>
    ) : video;

  if (mediaMode === 'browser') {
    return (
      <AbsoluteFill style={{ opacity, filter: glowUp ? GLOW_UP_FILTER : undefined }}>
        {zoomLayer(<BrowserVideo
          src={src}
          trimBefore={trimBeforeFrames}
          trimAfter={trimAfterFrames}
          objectFit="cover"
          style={{ width: '100%', height: '100%' }}
          muted={isMuted}
          volume={volumeProp}
          playbackRate={playbackRate}
          // Phones can take a long time to open a large camera file.
          delayRenderTimeoutInMilliseconds={BROWSER_MEDIA_TIMEOUT_MS}
          delayRenderRetries={2}
        />)}
        {replayOf && <ReplayBadge />}
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ opacity, filter: glowUp ? GLOW_UP_FILTER : undefined }}>
      {zoomLayer(<OffthreadVideo
        src={src}
        trimBefore={trimBeforeFrames}
        trimAfter={trimAfterFrames}
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        muted={isMuted}
        volume={volumeProp}
        delayRenderTimeoutInMilliseconds={OFFTHREAD_VIDEO_TIMEOUT_MS}
        playbackRate={playbackRate}
      />)}
      {replayOf && <ReplayBadge />}
    </AbsoluteFill>
  );
};

/** "REPLAY" label on goal replays (same look as the editor preview). */
// On a tall frame the scoreboard spans nearly the full width, so the badge
// goes just below it instead of beside it.
const ReplayBadge: React.FC = () => {
  const { width, height } = useVideoConfig();
  return (
  <div
    style={{
      position: 'absolute',
      top: height > width * 1.3 ? '11%' : '4%',
      right: '3%',
      padding: '0.4em 0.9em',
      borderRadius: 6,
      background: 'rgba(234,179,8,0.92)',
      color: '#000',
      fontFamily: 'system-ui, sans-serif',
      fontWeight: 800,
      fontSize: 28,
      letterSpacing: 2,
    }}
  >
    REPLAY
  </div>
  );
};
