// Draws telestration as SVG on a 1600×900 frame scaled to whatever box it's
// put in. Pure and hook-free, so the same component draws the editor preview
// and (phase 3) the exported video frames: what you see is what exports.
import type { Drawing, Point } from "./model"
import { FRAME_H, FRAME_W, curveControl } from "./drawGeometry"

const P = (p: Point) => ({ x: p.x * FRAME_W, y: p.y * FRAME_H })

function arrowHead(tip: { x: number; y: number }, from: { x: number; y: number }, size: number) {
  const a = Math.atan2(tip.y - from.y, tip.x - from.x)
  const l = { x: tip.x - size * Math.cos(a - 0.45), y: tip.y - size * Math.sin(a - 0.45) }
  const r = { x: tip.x - size * Math.cos(a + 0.45), y: tip.y - size * Math.sin(a + 0.45) }
  return `${tip.x},${tip.y} ${l.x},${l.y} ${r.x},${r.y}`
}

const STROKE = 7

/** A broadcast-style name tag, centred under a player; top edge at `y`. */
function NameTag({ x, y, text, color }: { x: number; y: number; text: string; color: string }) {
  const w = Math.max(70, text.length * 19 + 34)
  const top = Math.min(y, FRAME_H - 50)
  const left = Math.min(Math.max(4, x - w / 2), FRAME_W - w - 4)
  return (
    <g style={{ filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.5))" }}>
      <rect x={left} y={top} width={w} height={44} rx={8} fill="rgba(10,10,10,0.82)" />
      <rect x={left} y={top} width={8} height={44} rx={3} fill={color} />
      <text x={left + w / 2 + 4} y={top + 31} textAnchor="middle" fill="#fff" fontSize={28} fontWeight={700} fontFamily="system-ui, -apple-system, sans-serif">{text}</text>
    </g>
  )
}
const shadow = "drop-shadow(0 2px 3px rgba(0,0,0,0.6))"

export function Shape({ d, time = 0, ghost = false }: { d: Drawing; time?: number; ghost?: boolean }) {
  const c = d.color
  const pts = d.points.map(P)
  switch (d.kind) {
    case "arrow":
    case "dashed": {
      if (pts.length < 2) return null
      const [a, b] = pts
      return (
        <g style={{ filter: shadow }}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c} strokeWidth={STROKE} strokeLinecap="round" strokeDasharray={d.kind === "dashed" ? "22 16" : undefined} />
          <polygon points={arrowHead(b, a, 34)} fill={c} />
        </g>
      )
    }
    case "curve": {
      if (pts.length < 2) return null
      const [a, b] = pts
      const k = P(curveControl(d))
      return (
        <g style={{ filter: shadow }}>
          <path d={`M ${a.x} ${a.y} Q ${k.x} ${k.y} ${b.x} ${b.y}`} fill="none" stroke={c} strokeWidth={STROKE} strokeLinecap="round" />
          <polygon points={arrowHead(b, k, 34)} fill={c} />
        </g>
      )
    }
    case "line": {
      if (pts.length < 2) return null
      const [a, b] = pts
      return (
        <g style={{ filter: shadow }}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c} strokeWidth={STROKE + 2} strokeLinecap="round" />
          <circle cx={a.x} cy={a.y} r={10} fill={c} /><circle cx={b.x} cy={b.y} r={10} fill={c} />
        </g>
      )
    }
    case "circle": {
      // Broadcast-style player ring: soft glow, glowing floor fill, crisp ring,
      // thin inner ring and a slowly turning dashed outer ring (driven by the
      // video time, so the export turns exactly like the preview).
      if (pts.length < 2) return null
      const rx = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y))
      const ry = rx * 0.42
      const { x, y } = pts[0]
      const fill = `ring-fill-${d.id}`, glow = `ring-glow-${d.id}`
      const spin = (time * 40) % 1000
      // While tracing: just a thin see-through outline and a centre dot, so the
      // player stays visible through it.
      if (ghost) return (
        <g opacity={0.75}>
          <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="none" stroke={c} strokeWidth={3} strokeDasharray="12 8" />
          <circle cx={x} cy={y} r={5} fill={c} />
        </g>
      )
      return (
        <g>
          {d.label && <NameTag x={x} y={y + ry * 1.22 + 14} text={d.label} color={c} />}
          <defs>
            <radialGradient id={fill} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={c} stopOpacity={0.4} />
              <stop offset="70%" stopColor={c} stopOpacity={0.12} />
              <stop offset="100%" stopColor={c} stopOpacity={0} />
            </radialGradient>
            <filter id={glow} x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation={Math.max(3, rx * 0.12)} /></filter>
          </defs>
          <ellipse cx={x} cy={y} rx={rx * 1.05} ry={ry * 1.05} fill="none" stroke={c} strokeWidth={rx * 0.22} strokeOpacity={0.45} filter={`url(#${glow})`} />
          <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={`url(#${fill})`} />
          <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="none" stroke={c} strokeWidth={Math.max(3, rx * 0.09)} />
          <ellipse cx={x} cy={y} rx={rx * 0.68} ry={ry * 0.68} fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={Math.max(1.5, rx * 0.03)} />
          <ellipse cx={x} cy={y} rx={rx * 1.22} ry={ry * 1.22} fill="none" stroke={c} strokeOpacity={0.9} strokeWidth={Math.max(2, rx * 0.04)}
            strokeDasharray={`${rx * 0.35} ${rx * 0.22}`} strokeDashoffset={-spin} strokeLinecap="round" />
        </g>
      )
    }
    case "link": {
      // Joins two players: soft glow, solid line, white dashes running along
      // it (driven by video time) and a dot on each player.
      if (pts.length < 2) return null
      const [a, b] = pts
      const flow = (time * 60) % 1000
      return (
        <g>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c} strokeOpacity={0.35} strokeWidth={STROKE * 3} strokeLinecap="round" style={{ filter: "blur(4px)" }} />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c} strokeWidth={STROKE} strokeLinecap="round" style={{ filter: shadow }} />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeOpacity={0.85} strokeWidth={2.5} strokeDasharray="14 18" strokeDashoffset={-flow} strokeLinecap="round" />
          <circle cx={a.x} cy={a.y} r={9} fill={c} stroke="#fff" strokeWidth={3} />
          <circle cx={b.x} cy={b.y} r={9} fill={c} stroke="#fff" strokeWidth={3} />
        </g>
      )
    }
    case "spotlight": {
      if (pts.length < 2) return null
      const rx = Math.max(20, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y))
      const id = `spot-${d.id}`
      return (
        <g>
          <defs>
            <mask id={id}>
              <rect width={FRAME_W} height={FRAME_H} fill="white" />
              <ellipse cx={pts[0].x} cy={pts[0].y} rx={rx} ry={rx * 1.15} fill="black" />
            </mask>
          </defs>
          <rect width={FRAME_W} height={FRAME_H} fill="black" fillOpacity={0.55} mask={`url(#${id})`} />
          <ellipse cx={pts[0].x} cy={pts[0].y} rx={rx} ry={rx * 1.15} fill="none" stroke={c} strokeWidth={4} strokeOpacity={0.9} />
          {d.label && <NameTag x={pts[0].x} y={pts[0].y + rx * 1.15 + 14} text={d.label} color={c} />}
        </g>
      )
    }
    case "zone": {
      if (pts.length < 3) return null
      return <polygon points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill={c} fillOpacity={0.28} stroke={c} strokeWidth={4} strokeDasharray="14 10" />
    }
    case "freehand": {
      if (pts.length < 2) return null
      return <polyline points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={c} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" style={{ filter: shadow }} />
    }
    case "text": {
      const p = pts[0]
      const text = d.text ?? ""
      const w = Math.max(60, text.length * 24 + 36)
      return (
        <g>
          <rect x={p.x} y={p.y - 30} width={w} height={60} rx={12} fill="rgba(0,0,0,0.72)" stroke={c} strokeWidth={3} />
          <text x={p.x + 18} y={p.y + 12} fill="#fff" fontSize={36} fontWeight={700} fontFamily="system-ui, -apple-system, sans-serif">{text}</text>
        </g>
      )
    }
    case "number": {
      const p = pts[0]
      return (
        <g style={{ filter: shadow }}>
          <circle cx={p.x} cy={p.y} r={30} fill={c} stroke="#fff" strokeWidth={4} />
          <text x={p.x} y={p.y + 13} textAnchor="middle" fill={c === "#ffffff" || c === "#facc15" ? "#000" : "#fff"} fontSize={36} fontWeight={800} fontFamily="system-ui, -apple-system, sans-serif">{d.text ?? ""}</text>
        </g>
      )
    }
  }
}

type Props = { drawings: Drawing[]; selectedId?: string | null; className?: string; /** Video time (seconds), for animated details like the turning ring. */ time?: number; /** A drawing shown as a light outline (the one being traced). */ ghostId?: string | null }

/** All drawings for a moment, filling the box it's placed in. */
export function DrawingLayer({ drawings, selectedId, className = "", time = 0, ghostId = null }: Props) {
  // Spotlights first so other drawings sit on top of the dimming, then links
  // so the player rings sit on top of the lines joining them.
  const layer = (d: Drawing) => (d.kind === "spotlight" ? 0 : d.kind === "link" ? 1 : 2)
  const ordered = [...drawings].sort((a, b) => layer(a) - layer(b))
  const sel = drawings.find((d) => d.id === selectedId)
  return (
    <svg viewBox={`0 0 ${FRAME_W} ${FRAME_H}`} preserveAspectRatio="none" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} aria-hidden data-drawing-layer>
      {ordered.map((d) => <Shape key={d.id} d={d} time={time} ghost={d.id === ghostId} />)}
      {sel && sel.id !== ghostId && (() => {
        const xs = sel.points.map((p) => p.x * FRAME_W), ys = sel.points.map((p) => p.y * FRAME_H)
        const r = sel.kind === "circle" || sel.kind === "spotlight" ? Math.hypot(xs[1] - xs[0], ys[1] - ys[0]) : 0
        const x0 = Math.min(...xs) - 20 - r, y0 = Math.min(...ys) - 20 - (sel.kind === "spotlight" ? r * 1.15 : r * 0.42) - (sel.kind === "text" ? 30 : 0)
        const x1 = Math.max(...xs) + 20 + r + (sel.kind === "text" ? (sel.text?.length ?? 0) * 24 + 36 : 0), y1 = Math.max(...ys) + 20 + (sel.kind === "spotlight" ? r * 1.15 : r * 0.42) + (sel.kind === "text" ? 30 : 0)
        return <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="none" stroke="#fff" strokeWidth={3} strokeDasharray="10 8" />
      })()}
    </svg>
  )
}
