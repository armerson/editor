// The coaching video: for each clip an optional title card, then the clip
// played as pieces (normal, slow, frozen) with the coach's drawings and
// voice-over. Rendered on the device with @remotion/web-renderer and
// previewed with @remotion/player, so preview and export match.
import { AbsoluteFill, Freeze, Img, Sequence, interpolate, useCurrentFrame } from "remotion"
import { Audio, Video } from "@remotion/media"
import { DrawingLayer } from "../DrawingLayer"
import { drawingAt, resolveLinks, sourceTimeAt, visibleDrawings } from "../model"
import { zoomStyle } from "../view"
import { FADE_FRAMES, REEL_FPS, segmentFrames, type AnalysisReelProps, type ReelSegment } from "./buildReel"

const font = "system-ui, -apple-system, sans-serif"

function TitleCard({ s, heading, index, total }: { s: ReelSegment; heading?: string; index: number; total: number }) {
  return (
    <AbsoluteFill style={{ background: "#0a0a0f", alignItems: "center", justifyContent: "center", fontFamily: font, padding: 120, textAlign: "center" }}>
      {heading && <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 30, letterSpacing: 4, textTransform: "uppercase", marginBottom: 24 }}>{heading} · {index + 1} of {total}</div>}
      {s.category && <div style={{ color: s.category.color, fontSize: 34, fontWeight: 700, marginBottom: 12 }}>{s.category.name}</div>}
      <div style={{ color: "#fff", fontSize: 68, fontWeight: 800, lineHeight: 1.15 }}>{s.title || "Clip"}</div>
      {s.note && <div style={{ color: "rgba(255,255,255,0.75)", fontSize: 38, marginTop: 28, maxWidth: 1400, lineHeight: 1.35 }}>{s.note}</div>}
    </AbsoluteFill>
  )
}

function ClipDrawings({ s }: { s: ReelSegment }) {
  const frame = useCurrentFrame()
  const t = sourceTimeAt(s.pieces, frame / REEL_FPS)
  const sourceId = s.drawings[0]?.sourceId
  return sourceId ? <DrawingLayer drawings={resolveLinks(visibleDrawings(s.drawings, sourceId, t).map((d) => drawingAt(d, t)))} time={frame / REEL_FPS} /> : null
}

function Clip({ s, fade }: { s: ReelSegment; fade: boolean }) {
  const frame = useCurrentFrame()
  const total = Math.max(1, Math.ceil(s.seconds * REEL_FPS))
  const opacity = fade ? interpolate(frame, [0, FADE_FRAMES, total - FADE_FRAMES, total], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1
  const lens = s.pieces.map((p) => Math.max(1, Math.round((p.kind === "hold" ? p.seconds : (p.to - p.from) / p.rate) * REEL_FPS)))
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0))
  return (
    <AbsoluteFill style={{ background: "#000", opacity, overflow: "hidden" }}>
      {/* Same zoom CSS as the editor: video and drawings scale together. */}
      <AbsoluteFill style={zoomStyle(s.zoom)}>
      {s.pieces.map((p, i) => {
        const len = lens[i]
        const from = starts[i]
        return (
          <Sequence key={i} from={from} durationInFrames={len} layout="none">
            {p.kind === "hold" ? (
              <Freeze frame={0}>
                <Video src={s.src} trimBefore={Math.round(p.at * REEL_FPS)} muted objectFit="contain" style={{ width: "100%", height: "100%" }} delayRenderTimeoutInMilliseconds={120_000} />
              </Freeze>
            ) : (
              <Video src={s.src} trimBefore={Math.round(p.from * REEL_FPS)} trimAfter={Math.round(p.to * REEL_FPS)} playbackRate={p.rate}
                muted={p.rate !== 1} volume={s.commentarySrc ? 0.25 : 1} objectFit="contain" style={{ width: "100%", height: "100%" }} delayRenderTimeoutInMilliseconds={120_000} />
            )}
          </Sequence>
        )
      })}
      <ClipDrawings s={s} />
      </AbsoluteFill>
      {s.commentarySrc && <Audio src={s.commentarySrc} />}
      {s.category && (
        <div style={{ position: "absolute", left: 40, bottom: 36, display: "flex", alignItems: "center", gap: 14, padding: "10px 20px", borderRadius: 12, background: "rgba(0,0,0,0.6)", fontFamily: font }}>
          <span style={{ width: 18, height: 18, borderRadius: 9, background: s.category.color }} />
          <span style={{ color: "#fff", fontSize: 30, fontWeight: 700 }}>{s.title || s.category.name}</span>
        </div>
      )}
    </AbsoluteFill>
  )
}

export function AnalysisReel(props: AnalysisReelProps) {
  const titleFrames = Math.ceil(props.titleSeconds * REEL_FPS)
  const lens = props.segments.map((s) => segmentFrames(s, props.titleSeconds))
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0))
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {props.segments.map((s, i) => {
        const from = starts[i]
        return (
          <Sequence key={s.id + i} from={from} durationInFrames={lens[i]} name={s.title || `Clip ${i + 1}`}>
            {titleFrames > 0 && <Sequence durationInFrames={titleFrames}><TitleCard s={s} heading={props.heading} index={i} total={props.segments.length} /></Sequence>}
            <Sequence from={titleFrames}><Clip s={s} fade={props.fade} /></Sequence>
          </Sequence>
        )
      })}
      {props.branding?.badge && (
        <Img src={props.branding.badge} style={{ position: "absolute", right: 36, top: 30, width: 96, height: 96, objectFit: "contain", opacity: 0.9 }} />
      )}
    </AbsoluteFill>
  )
}
