// Drawing over the video: the touch/mouse layer (DrawSurface) and the
// collapsible toolbar (DrawToolbar). State lives in the workspace.
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { DrawingLayer } from "./DrawingLayer"
import { DRAW_COLOURS, LINKABLE, hitDrawing, moveDrawing, newDrawing, newLink, type Drawing, type DrawingKind, type Point } from "./model"

export type Tool = DrawingKind | "select"

const TOOLS: { id: Tool; label: string; icon: string; hint: string }[] = [
  { id: "select", label: "Move", icon: "✋", hint: "Tap a drawing to select it, drag to move it" },
  { id: "arrow", label: "Arrow", icon: "➚", hint: "Drag from start to end" },
  { id: "dashed", label: "Run", icon: "⇢", hint: "Dashed movement arrow: drag from start to end" },
  { id: "curve", label: "Curve", icon: "⤻", hint: "Drag from start to end; select it to bend it" },
  { id: "circle", label: "Player", icon: "◯", hint: "Drag from the player outwards" },
  { id: "link", label: "Link", icon: "⟷", hint: "Drag from one marked player to another: the line follows them both" },
  { id: "spotlight", label: "Spotlight", icon: "🔦", hint: "Drag from the player outwards: everything else dims" },
  { id: "line", label: "Line", icon: "━", hint: "Defensive line: drag across" },
  { id: "zone", label: "Zone", icon: "▭", hint: "Drag a box to shade a space" },
  { id: "freehand", label: "Pen", icon: "✎", hint: "Draw freely" },
  { id: "text", label: "Text", icon: "T", hint: "Tap where the label goes" },
  { id: "number", label: "Number", icon: "#", hint: "Tap a player to number them" },
]

type SurfaceProps = {
  sourceId: string
  time: number
  tool: Tool
  color: string
  visible: Drawing[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onAdd: (d: Drawing) => void
  onChange: (d: Drawing, commit: boolean) => void
  nextNumber: () => string
  /** Trace mode: the finger drives the selected drawing while the video plays slowly. */
  tracing?: boolean
  onTrace?: (phase: "down" | "move" | "up", p: Point) => void
  /** Short help when a gesture couldn't do anything. */
  onMessage?: (text: string) => void
}

/** Captures drawing gestures over the video (only while drawing is on). */
export function DrawSurface({ sourceId, time, tool, color, visible, selectedId, onSelect, onAdd, onChange, nextNumber, tracing, onTrace, onMessage }: SurfaceProps) {
  const box = useRef<HTMLDivElement | null>(null)
  const [draft, setDraft] = useState<Drawing | null>(null)
  const drag = useRef<{ start: Point; original: Drawing; handle?: boolean } | null>(null)

  const at = (e: ReactPointerEvent): Point => {
    const r = box.current!.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }
  }

  const [fingerDown, setFingerDown] = useState(false)
  // Tracing works like a trackpad: put the finger down anywhere (below or
  // beside the player, so it never hides them) and the ring doesn't jump; it
  // moves as the finger moves, keeping the gap it started with.
  const [touchMark, setTouchMark] = useState<{ finger: Point; ring: Point } | null>(null)
  const grab = useRef<Point | null>(null)
  const traced = (e: ReactPointerEvent): Point => {
    const p = at(e)
    if (!grab.current) {
      const ring = visible.find((d) => d.id === selectedId)?.points[0] ?? p
      grab.current = { x: ring.x - p.x, y: ring.y - p.y }
    }
    const ring = { x: Math.min(1, Math.max(0, p.x + grab.current.x)), y: Math.min(1, Math.max(0, p.y + grab.current.y)) }
    setTouchMark(Math.hypot(grab.current.x, grab.current.y) > 0.02 ? { finger: p, ring } : null)
    return ring
  }
  const down = (e: ReactPointerEvent) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    if (tracing) { grab.current = null; setFingerDown(true); onTrace?.("down", traced(e)); return }
    const p = at(e)
    if (tool === "select") {
      const sel = visible.find((d) => d.id === selectedId)
      // Bend handle of a selected curve.
      if (sel?.kind === "curve" && sel.points[2] && Math.hypot(sel.points[2].x - p.x, sel.points[2].y - p.y) < 0.04) { drag.current = { start: p, original: sel, handle: true }; return }
      const hit = hitDrawing(visible, p)
      onSelect(hit?.id ?? null)
      // Links sit on their players, so they're selected (to delete) but not dragged.
      if (hit && hit.kind !== "link") drag.current = { start: p, original: hit }
      return
    }
    if (tool === "text") {
      const text = window.prompt("Label text")?.trim()
      if (text) onAdd(newDrawing(sourceId, "text", [p], color, time, text.slice(0, 40)))
      return
    }
    if (tool === "number") { onAdd(newDrawing(sourceId, "number", [p], color, time, nextNumber())); return }
    setDraft(newDrawing(sourceId, tool, tool === "zone" ? [p, p, p, p] : [p, p], color, time))
  }

  const move = (e: ReactPointerEvent) => {
    if (tracing) { if (fingerDown) onTrace?.("move", traced(e)); return }
    const p = at(e)
    if (drag.current) {
      const { start, original, handle } = drag.current
      if (handle) onChange({ ...original, points: [original.points[0], original.points[1], p] }, false)
      else onChange(moveDrawing(original, p.x - start.x, p.y - start.y), false)
      return
    }
    if (!draft) return
    const a = draft.points[0]
    if (draft.kind === "freehand") setDraft({ ...draft, points: [...draft.points, p] })
    else if (draft.kind === "zone") setDraft({ ...draft, points: [a, { x: p.x, y: a.y }, p, { x: a.x, y: p.y }] })
    else setDraft({ ...draft, points: [a, p] })
  }

  const up = (e: ReactPointerEvent) => {
    if (tracing) { setFingerDown(false); setTouchMark(null); grab.current = null; onTrace?.("up", at(e)); return }
    if (drag.current) {
      const cur = visible.find((d) => d.id === drag.current!.original.id)
      if (cur) onChange(cur, true)
      drag.current = null
      return
    }
    if (!draft) return
    const [a, b] = draft.points
    if (draft.kind === "link") {
      const players = visible.filter((d) => LINKABLE.includes(d.kind))
      const from = hitDrawing(players, a), to = hitDrawing(players, b)
      if (from && to && from.id !== to.id) onAdd(newLink(from, to, color, time))
      else onMessage?.("Mark both players first (Player ring, Spotlight or Number), then drag from one to the other")
      setDraft(null)
      return
    }
    const size = draft.kind === "freehand" ? draft.points.length : Math.hypot((b?.x ?? a.x) - a.x, (b?.y ?? a.y) - a.y)
    // Ignore accidental taps.
    if ((draft.kind === "freehand" && size > 2) || (draft.kind !== "freehand" && size > 0.015)) {
      onAdd(draft.kind === "curve" ? { ...draft, points: [a, b, { x: (a.x + b.x) / 2 - (b.y - a.y) * 0.3, y: (a.y + b.y) / 2 + (b.x - a.x) * 0.3 }] } : draft)
    }
    setDraft(null)
  }

  return (
    <div ref={box} className="absolute inset-0 z-10 touch-none select-none [-webkit-touch-callout:none]" style={{ cursor: tool === "select" ? "pointer" : "crosshair" }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {draft && <DrawingLayer drawings={[draft]} />}
      {tracing && !fingerDown && (
        <div className="pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit max-w-[90%] rounded-full bg-black/70 px-3 py-1.5 text-center text-xs font-semibold text-white">
          ✍️ Put your finger down near the player (below or beside, not on them) and move as they move · lift to pause
        </div>
      )}
      {tracing && touchMark && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
          <line x1={`${touchMark.finger.x * 100}%`} y1={`${touchMark.finger.y * 100}%`} x2={`${touchMark.ring.x * 100}%`} y2={`${touchMark.ring.y * 100}%`} stroke="white" strokeOpacity={0.7} strokeWidth={2} strokeDasharray="4 4" />
          <circle cx={`${touchMark.finger.x * 100}%`} cy={`${touchMark.finger.y * 100}%`} r={7} fill="white" fillOpacity={0.5} />
        </svg>
      )}
      {(() => {
        const sel = visible.find((d) => d.id === selectedId)
        if (tool !== "select" || sel?.kind !== "curve" || !sel.points[2]) return null
        return <span className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-black/50" style={{ left: `${sel.points[2].x * 100}%`, top: `${sel.points[2].y * 100}%` }} />
      })()}
    </div>
  )
}

type ToolbarProps = {
  open: boolean
  onToggle: () => void
  tool: Tool
  setTool: (t: Tool) => void
  color: string
  setColor: (c: string) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  selected: Drawing | null
  onDelete: () => void
  onClear: () => void
  onShowFor: (seconds: number | "clip") => void
  /** Follow player (keyframes) for the selected drawing. */
  onFollow: () => void
  onStopFollow: () => void
  onRemoveKey: () => void
  onStep: (seconds: number) => void
  keyCount: number
  atKey: boolean
  /** Automatic following from here (on-device tracking). */
  onAutoFollow: () => void
  tracing: boolean
  onTraceToggle: () => void
  traceSpeed: number
  setTraceSpeed: (s: number) => void
  onCancelAuto: () => void
  auto: number | null
  onFreeze: () => void
  onSlowMo: () => void
  coaching: boolean
  setCoaching: (v: boolean) => void
  /** Squad names, offered for name tags. */
  players: string[]
  onLabel: (text: string) => void
}

export function DrawToolbar(p: ToolbarProps) {
  const hint = TOOLS.find((t) => t.id === p.tool)?.hint
  return (
    <div className="mt-2 rounded-xl border border-neutral-800 bg-neutral-900">
      <div className="flex flex-wrap items-center gap-1.5 p-1.5">
        <button type="button" onClick={p.onToggle} aria-expanded={p.open}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${p.open ? "bg-yellow-500 text-black" : "border border-neutral-700 text-neutral-200 hover:bg-neutral-800"}`}>
          ✏️ {p.open ? "Done drawing" : "Draw"}
        </button>
        <button type="button" onClick={p.onFreeze} className={chip} title="Hold this frame for 3 seconds during coaching playback and export">❄ Freeze here</button>
        <button type="button" onClick={p.onSlowMo} className={chip} title="Play the next 3 seconds at half speed during coaching playback and export">🐢 Slow-mo here</button>
        <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-[11px] text-neutral-300" title="Play freezes and slow motion as they'll appear in the video">
          <input type="checkbox" checked={p.coaching} onChange={(e) => p.setCoaching(e.target.checked)} className="h-3.5 w-3.5 accent-yellow-500" /> Coaching playback
        </label>
      </div>
      {p.open && (
        <div className="space-y-2 border-t border-neutral-800 p-2">
          <div className="flex flex-wrap gap-1" role="toolbar" aria-label="Drawing tools">
            {TOOLS.map((t) => (
              <button key={t.id} type="button" onClick={() => p.setTool(t.id)} aria-pressed={p.tool === t.id} title={t.hint}
                className={`flex min-w-12 flex-col items-center rounded-lg px-1.5 py-1 text-[10px] ${p.tool === t.id ? "bg-neutral-200 text-black" : "text-neutral-300 hover:bg-neutral-800"}`}>
                <span className="text-base leading-none">{t.icon}</span>{t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {DRAW_COLOURS.map((c) => (
              <button key={c} type="button" onClick={() => p.setColor(c)} aria-label={`Colour ${c}`} aria-pressed={p.color === c}
                className={`h-6 w-6 rounded-full border-2 ${p.color === c ? "border-white" : "border-neutral-700"}`} style={{ background: c }} />
            ))}
            <label className="relative h-6 w-6 cursor-pointer overflow-hidden rounded-full border-2 border-dashed border-neutral-500" title="Any colour (e.g. a team's kit)"
              style={{ background: DRAW_COLOURS.includes(p.color) ? "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" : p.color }}>
              <input type="color" value={p.color} onChange={(e) => p.setColor(e.target.value)} aria-label="Any colour" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            </label>
            <span className="mx-1 h-5 w-px bg-neutral-700" />
            <button type="button" disabled={!p.canUndo} onClick={p.onUndo} className={chip} aria-label="Undo">↶ Undo</button>
            <button type="button" disabled={!p.canRedo} onClick={p.onRedo} className={chip} aria-label="Redo">↷ Redo</button>
            <button type="button" onClick={p.onClear} className={chip}>Clear these</button>
          </div>
          {p.selected && (p.selected.kind === "circle" || p.selected.kind === "spotlight" || p.selected.kind === "number" || p.selected.kind === "text" || p.keyCount > 0) && (
            <div className="space-y-1.5 rounded-lg border border-yellow-700/40 bg-yellow-500/5 p-2 text-[11px] text-neutral-300">
              {p.keyCount === 0 && !p.tracing ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={p.onTraceToggle} className="rounded-lg bg-yellow-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-yellow-400">✍️ Trace the player</button>
                  <button type="button" onClick={p.onFollow} className={chip}>🎯 Step by step</button>
                  <button type="button" onClick={p.onAutoFollow} disabled={p.auto != null} className={`${chip} text-neutral-400`}>🤖 Try automatic</button>
                  <span className="w-full text-neutral-500">Trace: the clip plays slowly while your finger is down. Touch anywhere near the player (not on them): the ring moves as your finger moves, like a trackpad.</span>
                </div>
              ) : (
                <>
                  {p.tracing ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-yellow-300">✍️ Tracing</span>
                      <span className="text-neutral-400">speed</span>
                      {[0.5, 0.25].map((s) => (
                        <button key={s} type="button" onClick={() => p.setTraceSpeed(s)} className={`${chip} ${p.traceSpeed === s ? "bg-neutral-200 text-black" : ""}`}>{s === 0.5 ? "½×" : "¼×"}</button>
                      ))}
                      <button type="button" onClick={p.onTraceToggle} className="ml-auto rounded-lg bg-yellow-500 px-3 py-1 text-xs font-bold text-black">Done</button>
                    </div>
                  ) : (
                  <>
                  <p>🎯 Following: <b>{p.keyCount}</b> position{p.keyCount === 1 ? "" : "s"}{p.atKey ? " · one here" : ""}. Trace again from here, or step forward and drag it onto the player.</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={p.onTraceToggle} className="rounded-lg bg-yellow-500 px-2.5 py-1 text-[11px] font-bold text-black">✍️ Trace from here</button>
                    <button type="button" onClick={p.onAutoFollow} disabled={p.auto != null} className={`${chip} text-neutral-400`}>🤖 Automatic from here</button>
                    <button type="button" onClick={() => p.onStep(-0.5)} className={chip}>◂ 0.5s</button>
                    <button type="button" onClick={() => p.onStep(0.5)} className={chip}>0.5s ▸</button>
                    <button type="button" onClick={() => p.onStep(1)} className={chip}>1s ▸</button>
                    {p.atKey && <button type="button" onClick={p.onRemoveKey} className={chip}>Remove position here</button>}
                    <button type="button" onClick={p.onStopFollow} className={`${chip} text-neutral-400`}>Stop following</button>
                  </div>
                  </>
                  )}
                </>
              )}
              {p.auto != null && (
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded bg-neutral-800"><div className="h-full bg-yellow-500 transition-all" style={{ width: `${Math.round(p.auto * 100)}%` }} /></div>
                  <span className="tabular-nums">Following… {Math.round(p.auto * 100)}%</span>
                  <button type="button" onClick={p.onCancelAuto} className={chip}>Stop</button>
                </div>
              )}
            </div>
          )}
          {p.selected && (p.selected.kind === "circle" || p.selected.kind === "spotlight") && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-300">
              <label htmlFor="name-tag">🏷 Name tag</label>
              <input id="name-tag" list="name-tag-squad" value={p.selected.label ?? ""} onChange={(e) => p.onLabel(e.target.value.slice(0, 24))} placeholder="e.g. #7 Josh"
                className="w-32 rounded-md border border-neutral-700 bg-neutral-800 px-2 py-1 text-[11px] text-white placeholder-neutral-500" />
              <datalist id="name-tag-squad">{p.players.map((n) => <option key={n} value={n} />)}</datalist>
              {p.players.slice(0, 6).map((n) => <button key={n} type="button" onClick={() => p.onLabel(n)} className={chip}>{n}</button>)}
              {p.selected.label && <button type="button" onClick={() => p.onLabel("")} className={`${chip} text-neutral-400`}>Remove</button>}
            </div>
          )}
          {p.selected ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-300">
              Selected {KIND_NAMES[p.selected.kind] ?? p.selected.kind}: show for
              {[2, 4, 8].map((s) => <button key={s} type="button" onClick={() => p.onShowFor(s)} className={chip}>{s}s</button>)}
              <button type="button" onClick={() => p.onShowFor("clip")} className={chip}>whole clip</button>
              <button type="button" onClick={p.onDelete} className={`${chip} border-red-900 text-red-400`}>Delete</button>
            </div>
          ) : (
            <p className="text-[11px] text-neutral-500">{hint}. Drawings appear from this moment for 4 s; select one to change that.</p>
          )}
        </div>
      )}
    </div>
  )
}

const KIND_NAMES: Partial<Record<DrawingKind, string>> = { circle: "player ring", dashed: "run", freehand: "drawing" }

const chip = "rounded-md border border-neutral-700 px-2 py-1 text-[11px] text-neutral-200 hover:bg-neutral-800 disabled:opacity-40"
