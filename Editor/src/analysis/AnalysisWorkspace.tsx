// QuickCut Analysis workspace (phase 1): load match footage, tag moments
// with one tap, adjust clips, filter, and keep everything on this device.
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react"
import { Player, type PlayerApi } from "./Player"
import { TagList } from "./TagList"
import { DrawingLayer } from "./DrawingLayer"
import { FirstTips } from "./FirstTips"
import { DrawSurface, DrawToolbar, type Tool } from "./Telestrator"
import {
  CATEGORY_COLOURS, DRAW_COLOURS, addCategory, createTag, crossedFreeze, filterTags, formatClock, matchSource, newProject, parseAnalysisProject, rateAt, removeCategory, setTagBound, visibleDrawings,
  newPlaylist, drawingAt, withoutDrawings, hasKeyAt, removeKeyAt, resolveLinks, setKeyAt, traceKeyAt, type AnalysisProject, type AnalysisSource, type Drawing, type Playlist, type Tag,
} from "./model"
import { audioKey, deleteAnalysis, listAnalyses, loadAnalysis, loadAnalysisById, loadSourceFile, saveAnalysis, storeSourceFile } from "./storage"
import { ReviewPanel } from "./ReviewPanel"
import { LaneTimeline } from "./LaneTimeline"
import { applyContext, detectImport, importEvents, type EventsFile, type MatchContext } from "./interop"
import { reportJson } from "./summary"
import { NO_ZOOM, isZoomed, snapToFrame, type Zoom } from "./view"
import { trackOnDevice } from "./tracker"
import { PlaylistPanel } from "./PlaylistPanel"
import { ExportPanel } from "./ExportPanel"
import { buildReel, type ReelItem } from "./render/buildReel"
import { idbDelete, idbGet, idbSave } from "../idb"
import { MoreOptions } from "../components/ui"
import { isVideoFile } from "../lib/media"

type Props = { active: boolean }

/** Reads a video's length without decoding it (fine for full matches). */
function readDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video")
    const url = URL.createObjectURL(file)
    const done = (d: number) => { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); resolve(d) }
    v.preload = "metadata"
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : 0)
    v.onerror = () => done(0)
    v.src = url
  })
}

export function AnalysisWorkspace({ active }: Props) {
  const [project, setProject] = useState<AnalysisProject>(() => loadAnalysis() ?? newProject())
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [missing, setMissing] = useState<string[]>([])
  const [activeSourceId, setActiveSourceId] = useState<string | null>(() => project.sources[0]?.id ?? null)
  const [time, setTime] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filterCats, setFilterCats] = useState<string[]>([])
  const [filterPlayer, setFilterPlayer] = useState("")
  const [status, setStatus] = useState<string | null>(null)
  const [panel, setPanel] = useState<"moments" | "playlists" | "review" | "export">("moments")
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(() => project.playlists[0]?.id ?? null)
  const [exportWhat, setExportWhat] = useState<string>("shown")
  // Voice-over
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({})
  const [recordingId, setRecordingId] = useState<string | null>(null)
  const recorder = useRef<{ rec: MediaRecorder; chunks: Blob[]; tag: Tag; started: number; stream: MediaStream } | null>(null)
  const liveAudio = useRef<HTMLAudioElement | null>(null)
  const [newCat, setNewCat] = useState({ name: "", color: CATEGORY_COLOURS[6] })
  const player = useRef<PlayerApi | null>(null)
  const fileInput = useRef<HTMLInputElement | null>(null)
  const importInput = useRef<HTMLInputElement | null>(null)
  const dataInput = useRef<HTMLInputElement | null>(null)
  const [kickoff, setKickoff] = useState(0)
  const [viewZoom, setViewZoom] = useState<Zoom>(NO_ZOOM)
  const clipEnd = useRef<number | null>(null)
  // Drawing
  const [drawOpen, setDrawOpen] = useState(false)
  const [tool, setTool] = useState<Tool>("arrow")
  const [color, setColor] = useState(DRAW_COLOURS[0])
  const [drawSelected, setDrawSelected] = useState<string | null>(null)
  const [past, setPast] = useState<Drawing[][]>([])
  const [future, setFuture] = useState<Drawing[][]>([])
  const dragging = useRef(false)
  // Coaching playback: freezes and slow motion play as they'll export.
  const [coaching, setCoaching] = useState(true)
  const prevTime = useRef(0)
  const freezeTimer = useRef<number | null>(null)

  const update = (fn: (p: AnalysisProject) => AnalysisProject) => setProject((p) => ({ ...fn(p), updatedAt: Date.now() }))
  const say = (msg: string) => { setStatus(msg); window.setTimeout(() => setStatus((s) => (s === msg ? null : s)), 3000) }

  // Reopen saved match videos from this device; list any that need relinking.
  useEffect(() => {
    let live = true
    void (async () => {
      const found: Record<string, string> = {}
      const gone: string[] = []
      for (const s of project.sources) {
        const file = await loadSourceFile(s.id)
        if (file) found[s.id] = URL.createObjectURL(file)
        else gone.push(s.id)
      }
      const audio: Record<string, string> = {}
      for (const t of project.tags) if (t.commentary) { const f = await idbGet(audioKey(t.commentary.id)).catch(() => undefined); if (f) audio[t.commentary.id] = URL.createObjectURL(f) }
      if (live) { setUrls((u) => ({ ...found, ...u })); setMissing(gone); setAudioUrls((a) => ({ ...audio, ...a })) }
    })()
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id])

  // Autosave (1 s after the last change).
  useEffect(() => {
    const t = window.setTimeout(() => { if (!saveAnalysis(project)) say("Couldn't save on this device (storage full?)") }, 1000)
    return () => window.clearTimeout(t)
  }, [project])

  // Pause when switching to the Highlights workspace.
  useEffect(() => { if (!active) player.current?.pause() }, [active])

  const source = project.sources.find((s) => s.id === activeSourceId) ?? null
  const src = source ? urls[source.id] ?? null : null
  const catById = useMemo(() => new Map(project.categories.map((c) => [c.id, c])), [project.categories])
  const visibleTags = filterTags(project.tags, { categoryIds: filterCats, player: filterPlayer || undefined })
  const selected = project.tags.find((t) => t.id === selectedId) ?? null
  const markers = project.tags.filter((t) => t.sourceId === activeSourceId && (!filterCats.length || filterCats.includes(t.categoryId)))
    .map((t) => ({ id: t.id, time: t.time, color: catById.get(t.categoryId)?.color ?? "#737373", label: `${catById.get(t.categoryId)?.name ?? "Tag"} ${formatClock(t.time)}` }))

  async function addVideos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).filter(isVideoFile)
    e.target.value = ""
    for (const file of files) {
      const existing = matchSource(project.sources, file)
      const id = existing?.id ?? crypto.randomUUID()
      const url = URL.createObjectURL(file)
      setUrls((u) => ({ ...u, [id]: url }))
      if (existing) {
        setMissing((m) => m.filter((x) => x !== id))
        say(`Relinked ${file.name}`)
      } else {
        const duration = await readDuration(file)
        const s: AnalysisSource = { id, name: file.name, size: file.size, duration }
        update((p) => ({ ...p, sources: [...p.sources, s] }))
        setActiveSourceId(id)
      }
      // Keep a copy on this device so the project reopens after a reload.
      storeSourceFile(id, file).catch(() => say("Couldn't keep a copy on this device; you may need to add the video again next time."))
    }
  }

  function tag(categoryId: string) {
    if (!source) return
    const t = createTag(project, source, player.current?.video()?.currentTime ?? time, categoryId)
    update((p) => ({ ...p, tags: [...p.tags, t] }))
    say(`Tagged: ${catById.get(categoryId)?.name ?? ""} at ${formatClock(t.time)}`)
  }

  const changeTag = (t: Tag) => update((p) => ({ ...p, tags: p.tags.map((x) => (x.id === t.id ? t : x)) }))
  const deleteTag = (id: string) => { update((p) => ({ ...p, tags: p.tags.filter((t) => t.id !== id) })); if (selectedId === id) setSelectedId(null) }

  function selectTag(t: Tag) {
    setSelectedId((cur) => (cur === t.id ? null : t.id))
    if (t.zoom) setViewZoom(t.zoom)
    if (t.sourceId !== activeSourceId) setActiveSourceId(t.sourceId)
    window.setTimeout(() => player.current?.seek(t.time), t.sourceId !== activeSourceId ? 300 : 0)
  }

  function playClip(t: Tag, withVoice = true) {
    setViewZoom(t.zoom ?? NO_ZOOM)
    liveAudio.current?.pause()
    const url = withVoice && t.commentary ? audioUrls[t.commentary.id] : undefined
    if (url) { liveAudio.current = new Audio(url); void liveAudio.current.play().catch(() => {}) }
    if (t.sourceId !== activeSourceId) setActiveSourceId(t.sourceId)
    clipEnd.current = t.end
    window.setTimeout(() => { player.current?.seek(t.start); player.current?.play() }, t.sourceId !== activeSourceId ? 300 : 0)
  }

  function onTime(t: number) {
    setTime(t)
    const v = player.current?.video()
    if (tracing) {
      // A position about every 0.1 s of video while the finger is down.
      if (finger.current && v && !v.paused && Math.abs(t - lastTraceKey.current) >= 0.1) traceTo(t, finger.current)
      prevTime.current = t
      return
    }
    if (clipEnd.current != null && t >= clipEnd.current) { player.current?.pause(); clipEnd.current = null; if (recorder.current) window.setTimeout(() => stopRecording(), 400) }
    if (coaching && v && !v.paused && activeSourceId) {
      const f = crossedFreeze(project.freezes, activeSourceId, prevTime.current, t)
      if (f) {
        v.pause()
        v.currentTime = f.time
        freezeTimer.current = window.setTimeout(() => { freezeTimer.current = null; void v.play().catch(() => {}) }, f.seconds * 1000)
      }
      const want = rateAt(project.slowMos, activeSourceId, t) * (rateAt(project.slowMos, activeSourceId, t) === 1 ? player.current?.speed() ?? 1 : 1)
      if (Math.abs(v.playbackRate - want) > 0.01) v.playbackRate = want
    }
    prevTime.current = t
  }

  // ── Voice-over: plays the clip (with freezes and slow motion) while recording the microphone ──
  async function startRecording(t: Tag) {
    if (recorder.current) { stopRecording(); return }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { say("This browser can't record audio"); return }
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }) } catch { say("Microphone not allowed. Check the browser's permission for this site."); return }
    const rec = new MediaRecorder(stream)
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    recorder.current = { rec, chunks, tag: t, started: performance.now(), stream }
    rec.start()
    setRecordingId(t.id)
    setCoaching(true)
    playClip(t, false)
    say("Recording: talk through the clip. It stops at the end of the clip.")
  }

  function stopRecording() {
    const r = recorder.current
    if (!r) return
    recorder.current = null
    setRecordingId(null)
    player.current?.pause()
    r.rec.onstop = async () => {
      r.stream.getTracks().forEach((tr) => tr.stop())
      const blob = new Blob(r.chunks, { type: r.rec.mimeType || "audio/webm" })
      const seconds = (performance.now() - r.started) / 1000
      if (seconds < 0.5 || blob.size === 0) return
      const id = crypto.randomUUID()
      try { await idbSave(audioKey(id), new File([blob], `${id}.audio`, { type: blob.type })) } catch { say("Couldn't keep the recording on this device"); return }
      const old = project.tags.find((x) => x.id === r.tag.id)?.commentary
      if (old) idbDelete(audioKey(old.id)).catch(() => {})
      setAudioUrls((a) => ({ ...a, [id]: URL.createObjectURL(blob) }))
      update((p) => ({ ...p, tags: p.tags.map((x) => (x.id === r.tag.id ? { ...x, commentary: { id, seconds } } : x)) }))
      say(`Voice-over saved (${Math.round(seconds)} s)`)
    }
    r.rec.stop()
  }

  function removeCommentary(t: Tag) {
    if (!t.commentary) return
    idbDelete(audioKey(t.commentary.id)).catch(() => {})
    changeTag({ ...t, commentary: undefined })
  }

  // ── Playlists ──
  const activePlaylist = project.playlists.find((p) => p.id === activePlaylistId) ?? null
  const changePlaylist = (pl: Playlist) => update((p) => ({ ...p, playlists: p.playlists.map((x) => (x.id === pl.id ? pl : x)) }))
  function addToPlaylist(t: Tag) {
    let pl = activePlaylist
    if (!pl) { pl = newPlaylist("Review"); update((p) => ({ ...p, playlists: [...p.playlists, pl!] })); setActivePlaylistId(pl.id) }
    if (pl.items.some((i) => i.tagId === t.id)) { say(`Already in “${pl.name}”`); return }
    const next = { ...pl, items: [...pl.items, { id: crypto.randomUUID(), tagId: t.id, title: "", note: "" }] }
    update((p) => ({ ...p, playlists: p.playlists.some((x) => x.id === next.id) ? p.playlists.map((x) => (x.id === next.id ? next : x)) : [...p.playlists, next] }))
    say(`Added to “${pl.name}”`)
  }

  // ── Export ──
  function branding() {
    try {
      const profiles = JSON.parse(localStorage.getItem("editor-club-profiles") ?? "[]") as { id: string; teamName?: string; homeBadgeUrl?: string }[]
      const last = localStorage.getItem("quickcut-last-branding")
      const pr = profiles.find((x) => x.id === last) ?? profiles[0]
      return pr ? { name: pr.teamName, badge: pr.homeBadgeUrl && !pr.homeBadgeUrl.startsWith("blob:") ? pr.homeBadgeUrl : undefined } : undefined
    } catch { return undefined }
  }
  const exportChoice = (() => {
    const tagById = new Map(project.tags.map((t) => [t.id, t]))
    if (exportWhat === "selected") return { items: selected ? [{ tag: selected }] : [], heading: undefined, titles: false, fade: true, name: "clip" }
    if (exportWhat.startsWith("playlist:")) {
      const pl = project.playlists.find((p) => p.id === exportWhat.slice(9))
      const items: ReelItem[] = (pl?.items ?? []).flatMap((i) => { const tag = tagById.get(i.tagId); return tag ? [{ tag, title: i.title, note: i.note }] : [] })
      return { items, heading: pl?.name, titles: pl?.titles ?? true, fade: pl?.transition !== "cut", name: pl?.name ?? "playlist" }
    }
    if (exportWhat.startsWith("player:")) {
      const who = exportWhat.slice(7)
      return { items: filterTags(project.tags, { player: who }).map((tag) => ({ tag })), heading: who, titles: true, fade: true, name: `${who}-review` }
    }
    return { items: visibleTags.map((tag) => ({ tag })), heading: project.title, titles: true, fade: true, name: project.title }
  })()
  const reel = buildReel(project, exportChoice.items, {
    srcFor: (id) => urls[id], commentaryFor: (t) => (t.commentary ? audioUrls[t.commentary.id] : undefined),
    titles: exportChoice.titles, fade: exportChoice.fade, branding: branding(), heading: exportChoice.heading,
  })

  /** Saves the current frame with its drawings as a PNG. */
  async function saveStill() {
    const v = player.current?.video()
    if (!v || !v.videoWidth) return
    const w = 1600, h = 900
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h
    const ctx = canvas.getContext("2d")!
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h)
    const scale = Math.min(w / v.videoWidth, h / v.videoHeight)
    ctx.drawImage(v, (w - v.videoWidth * scale) / 2, (h - v.videoHeight * scale) / 2, v.videoWidth * scale, v.videoHeight * scale)
    const svg = document.querySelector("[data-drawing-layer]") as SVGSVGElement | null
    if (svg && shown.length) {
      const clone = svg.cloneNode(true) as SVGSVGElement
      clone.setAttribute("width", String(w)); clone.setAttribute("height", String(h)); clone.setAttribute("xmlns", "http://www.w3.org/2000/svg")
      const img = new Image()
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(clone))
      await img.decode().catch(() => {})
      ctx.drawImage(img, 0, 0, w, h)
    }
    canvas.toBlob((b) => {
      if (!b) return
      const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${project.title.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-") || "frame"}-${formatClock(time).replace(/:/g, "-")}.png`; a.click()
      window.setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    }, "image/png")
  }

  // ── Drawing ──
  const setDrawings = (next: Drawing[], record = true) => {
    if (record) { setPast((h) => [...h.slice(-49), project.drawings]); setFuture([]) }
    update((p) => ({ ...p, drawings: next }))
  }
  const undo = () => { const prev = past.at(-1); if (!prev) return; setFuture((f) => [project.drawings, ...f]); setPast((h) => h.slice(0, -1)); update((p) => ({ ...p, drawings: prev })); setDrawSelected(null) }
  const redo = () => { const next = future[0]; if (!next) return; setPast((h) => [...h, project.drawings]); setFuture((f) => f.slice(1)); update((p) => ({ ...p, drawings: next })) }
  // Drawings where they are at this moment (followed ones glide between their positions).
  const shown = activeSourceId ? resolveLinks(visibleDrawings(project.drawings, activeSourceId, time).map((d) => drawingAt(d, time))) : []
  const selectedDrawing = project.drawings.find((d) => d.id === drawSelected) ?? null
  const openDrawing = (open: boolean) => { setDrawOpen(open); if (open) { player.current?.pause(); if (freezeTimer.current) { window.clearTimeout(freezeTimer.current); freezeTimer.current = null } } else setDrawSelected(null) }
  const changeDrawing = (d: Drawing, commit: boolean) => {
    if (!commit && !dragging.current) { dragging.current = true; setPast((h) => [...h.slice(-49), project.drawings]); setFuture([]) }
    if (commit) dragging.current = false
    // A followed drawing moved at this moment gets a position here instead of moving everywhere.
    update((p) => ({ ...p, drawings: p.drawings.map((x) => (x.id !== d.id ? x : x.keys?.length ? setKeyAt(x, time, d.points) : d)) }))
  }
  const followSelected = () => {
    if (!selectedDrawing) return
    const here = drawingAt(selectedDrawing, time)
    const tagHere = project.tags.find((t) => t.sourceId === selectedDrawing.sourceId && time >= t.start && time <= t.end)
    const followed = setKeyAt({ ...selectedDrawing, end: Math.max(selectedDrawing.end, tagHere?.end ?? time + 8) }, time, here.points)
    setDrawings(project.drawings.map((d) => (d.id === followed.id ? followed : d)))
    say("Now step forward and drag it back onto the player")
  }
  const stopFollowing = () => {
    if (!selectedDrawing) return
    const here = drawingAt(selectedDrawing, time)
    setDrawings(project.drawings.map((d) => (d.id === selectedDrawing.id ? { ...d, points: here.points, keys: undefined } : d)))
  }
  // ── Auto-follow: tracks the player on this device and adds positions ──
  const [auto, setAuto] = useState<number | null>(null)
  const autoAbort = useRef<AbortController | null>(null)
  async function autoFollow() {
    if (!selectedDrawing || !src || auto != null) return
    const base = selectedDrawing
    const here = drawingAt(base, time)
    const centre = here.points[0]
    // Ring radius as a fraction of the frame width (drawings use a 1600×900 frame).
    const ringRadius = here.points[1] ? Math.hypot((here.points[1].x - centre.x) * 1600, (here.points[1].y - centre.y) * 900) / 1600 : 0.02
    const tagHere = project.tags.find((t) => t.sourceId === base.sourceId && time >= t.start && time < t.end)
    const to = Math.min(source?.duration ?? time + 8, tagHere?.end ?? time + 8)
    if (to - time < 0.3) { say("Move back a little: there's nothing left of the clip to follow"); return }
    player.current?.pause()
    const ctrl = new AbortController()
    autoAbort.current = ctrl
    setAuto(0)
    try {
      const opts = { from: time, to, start: centre, ringRadius, fps: source?.fps, signal: ctrl.signal, onProgress: (f: number) => setAuto(Math.min(1, f)) }
      // The classic tracker (starting from the player's measured size) matched
      // VitTrack on the benchmarks and is faster with no download, so it's the
      // default. ?tracker=vit tries VitTrack (on-device AI), e.g. to compare on
      // real footage; the classic tracker takes over if it can't run.
      let res: Awaited<ReturnType<typeof trackOnDevice>> | null = null
      if (new URLSearchParams(window.location.search).get("tracker") === "vit") {
        try {
          const { trackWithVit } = await import("./vitFollow")
          res = await trackWithVit(src, opts)
        } catch (err) {
          if (ctrl.signal.aborted) throw err
          console.warn("VitTrack unavailable, using the classic tracker", err)
        }
      }
      res ??= await trackOnDevice(src, opts)
      // Stay visible to the end of the clip, so a lost ring can be dragged back on.
      let d = setKeyAt({ ...base, end: Math.max(base.end, to) }, time, here.points)
      for (const pt of res.points) {
        const dx = pt.x - centre.x, dy = pt.y - centre.y
        d = setKeyAt(d, pt.t, here.points.map((p) => ({ x: p.x + dx, y: p.y + dy })))
      }
      setDrawings(project.drawings.map((x) => (x.id === d.id ? d : x)))
      if (res.lostAt != null) {
        player.current?.seek(res.lostAt)
        say(`Lost the player at ${formatClock(res.lostAt, true)}. Drag the ring back onto them and tap Auto-follow again.`)
      } else if (!ctrl.signal.aborted) say(`Followed to ${formatClock(res.points.at(-1)?.t ?? to, true)}. Play it back and drag the ring to fix any slips.`)
    } catch (err) {
      say(err instanceof Error ? err.message : "Couldn't follow the player")
    } finally {
      setAuto(null)
      autoAbort.current = null
    }
  }
  // ── Trace: the finger drives the ring while the clip plays slowly ──
  const [tracing, setTracing] = useState(false)
  const [traceSpeed, setTraceSpeed] = useState(0.5)
  const finger = useRef<{ x: number; y: number } | null>(null)
  const lastTraceKey = useRef(-1)
  function toggleTrace() {
    if (tracing) { setTracing(false); finger.current = null; player.current?.pause(); return }
    if (!selectedDrawing) return
    setPast((h) => [...h.slice(-49), project.drawings]); setFuture([])
    setTool("select"); setTracing(true); player.current?.pause()
    say("Touch near the player (not on them) and move as they move; the clip plays slowly while you do. Slipped? Go back a little and trace that bit again.")
  }
  /**
   * Moves the traced drawing so its centre is under the finger at `t`. While
   * the finger stays down, older positions passed on the way are replaced, so
   * a slip is fixed by going back a little and tracing that bit again.
   */
  function traceTo(t: number, p: { x: number; y: number }, continuing = true) {
    const id = drawSelected
    if (!id) return
    const prev = continuing ? lastTraceKey.current : -1
    update((pr) => ({ ...pr, drawings: pr.drawings.map((d) => {
      if (d.id !== id) return d
      const here = drawingAt(d, t)
      const dx = p.x - here.points[0].x, dy = p.y - here.points[0].y
      const pts = here.points.map((q) => ({ x: q.x + dx, y: q.y + dy }))
      return prev >= 0 && prev < t ? traceKeyAt(d, prev, t, pts) : setKeyAt(d, t, pts)
    }) }))
    lastTraceKey.current = t
  }
  function onTrace(phase: "down" | "move" | "up", p: { x: number; y: number }) {
    const v = player.current?.video()
    if (!v) return
    if (phase === "down") {
      finger.current = p
      traceTo(v.currentTime, p, false)
      v.playbackRate = traceSpeed
      void v.play().catch(() => {})
    } else if (phase === "move") finger.current = p
    else { finger.current = null; v.pause(); v.playbackRate = player.current?.speed() ?? 1 }
  }
  const removeKeyHere = () => { if (selectedDrawing) setDrawings(project.drawings.map((d) => (d.id === selectedDrawing.id ? removeKeyAt(d, time) : d))) }
  const showFor = (s: number | "clip") => {
    if (!selectedDrawing) return
    const tagHere = project.tags.find((t) => t.sourceId === selectedDrawing.sourceId && selectedDrawing.start >= t.start && selectedDrawing.start <= t.end)
    const end = s === "clip" ? (tagHere?.end ?? selectedDrawing.start + 8) : selectedDrawing.start + s
    setDrawings(project.drawings.map((d) => (d.id === selectedDrawing.id ? { ...d, end } : d)))
  }
  const addFreeze = () => { if (!activeSourceId) return; update((p) => ({ ...p, freezes: [...p.freezes.filter((f) => !(f.sourceId === activeSourceId && Math.abs(f.time - time) < 0.2)), { id: crypto.randomUUID(), sourceId: activeSourceId, time: source?.fps ? snapToFrame(time, source.fps) + 0.5 / source.fps : time, seconds: 3 }] })); say(`Freeze for 3 s at ${formatClock(time, true)}`) }
  const addSlowMo = () => { if (!activeSourceId) return; update((p) => ({ ...p, slowMos: [...p.slowMos, { id: crypto.randomUUID(), sourceId: activeSourceId, start: time, end: time + 3, rate: 0.5 }] })); say(`Slow motion from ${formatClock(time, true)} for 3 s`) }

  // Keyboard: space, ←/→, , and . (frames), 1–9 tag, F fullscreen, [ ] clip bounds.
  const keys = useRef({ tag, selected, source, undo: () => {}, redo: () => {}, deleteDrawing: () => {} })
  keys.current = {
    tag, selected, source, undo, redo,
    deleteDrawing: () => { if (drawOpen && drawSelected) { setDrawings(withoutDrawings(project.drawings, [drawSelected])); setDrawSelected(null) } },
  }
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable) return
      const k = keys.current
      if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) { e.preventDefault(); if (e.shiftKey) k.redo(); else k.undo(); return }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || e.key === "Y")) { e.preventDefault(); k.redo(); return }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === "Delete" || e.key === "Backspace") { k.deleteDrawing(); return }
      const p = player.current
      if (!p) return
      if (e.key === " ") { e.preventDefault(); p.toggle() }
      else if (e.key === "ArrowLeft") { e.preventDefault(); p.skip(e.shiftKey ? -1 : -5) }
      else if (e.key === "ArrowRight") { e.preventDefault(); p.skip(e.shiftKey ? 1 : 5) }
      else if (e.key === ",") p.step(-1)
      else if (e.key === ".") p.step(1)
      else if (e.key === "f" || e.key === "F") p.fullscreen()
      else if (/^[1-9]$/.test(e.key)) { const c = project.categories[Number(e.key) - 1]; if (c) { e.preventDefault(); k.tag(c.id) } }
      else if ((e.key === "[" || e.key === "]") && k.selected && k.source) {
        const v = p.video()
        if (v) changeTag(setTagBound(k.selected, e.key === "[" ? "start" : "end", v.currentTime, k.source.duration))
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, project.categories])

  function exportProject() {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `${project.title.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-") || "analysis"}.quickcut-analysis.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function importProject(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    const p = parseAnalysisProject(await file.text())
    if (!p) { say("That isn't a QuickCut analysis file"); return }
    switchTo(listAnalyses().some((e) => e.id === p.id) ? { ...p, id: crypto.randomUUID(), title: `${p.title} (copy)` } : p)
    say("Analysis opened. Add the match video if it asks to be relinked.")
  }

  /** Match details (squad, fixture) or events (Veo/spreadsheet/other tools) into this analysis. */
  async function importData(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    const d = detectImport(file.name, await file.text())
    if (d.kind === "context") { update((p) => applyContext(p, d.data)); say("Match details and squad added") }
    else if (d.kind === "events") {
      if (!activeSourceId) { say("Add the match video first, then import its events"); return }
      const { project: next, added } = importEvents(project, activeSourceId, d.events, kickoff)
      update(() => next)
      say(`Imported ${added} moment${added === 1 ? "" : "s"}${d.events.length > added ? ` (${d.events.length - added} skipped: duplicates or outside the video)` : ""}`)
    } else say("That file isn't a format QuickCut knows (see the integrations guide)")
  }

  // Other apps (e.g. ClubOS) can send match details or events, or ask for the
  // review, with window.postMessage. Each site is asked for permission first.
  const bridge = useRef({ project, activeSourceId, kickoff, update, say })
  bridge.current = { project, activeSourceId, kickoff, update, say }
  useEffect(() => {
    const KEY = "quickcut-allowed-origins"
    const allowed = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") } catch { return [] } }
    // Adding data and reading the review are separate permissions.
    const ask = (origin: string, access: "add" | "read", what: string) => {
      const grant = `${origin}|${access}`
      if (allowed().includes(grant)) return true
      if (!window.confirm(`${origin} wants to ${what}. Allow this site? (You can only undo this by clearing site data.)`)) return false
      try { localStorage.setItem(KEY, JSON.stringify([...allowed(), grant])) } catch { /* private mode */ }
      return true
    }
    const onMessage = (ev: MessageEvent) => {
      const m = ev.data as { type?: string; payload?: unknown; offset?: number }
      if (!m || typeof m.type !== "string" || !m.type.startsWith("quickcut:") || ev.origin === window.location.origin) return
      const b = bridge.current
      if (m.type === "quickcut:context" && ask(ev.origin, "add", "add match details, squads or tagged moments to your analysis")) {
        b.update((p) => applyContext(p, m.payload as MatchContext)); b.say(`Match details received from ${ev.origin}`)
      } else if (m.type === "quickcut:events" && b.activeSourceId && ask(ev.origin, "add", "add match details, squads or tagged moments to your analysis")) {
        const f = m.payload as EventsFile
        const r = importEvents(b.project, b.activeSourceId, Array.isArray(f?.events) ? f.events : [], typeof m.offset === "number" ? m.offset : b.kickoff)
        b.update(() => r.project); b.say(`${r.added} moments received from ${ev.origin}`)
      } else if (m.type === "quickcut:get-report" && ask(ev.origin, "read", "read your match review (tags, notes and player names, no video)")) {
        (ev.source as Window | null)?.postMessage({ type: "quickcut:report", payload: reportJson(b.project) }, ev.origin)
      }
    }
    window.addEventListener("message", onMessage)
    window.opener?.postMessage({ type: "quickcut:ready", version: 1 }, "*")
    return () => window.removeEventListener("message", onMessage)
  }, [])

  function switchTo(p: AnalysisProject) {
    saveAnalysis(project)
    setUrls({}); setAudioUrls({}); setSelectedId(null); setDrawSelected(null); setPast([]); setFuture([])
    setProject(p); setActiveSourceId(p.sources[0]?.id ?? null); setMissing([]); setActivePlaylistId(p.playlists[0]?.id ?? null)
  }
  const startNew = () => switchTo(newProject())

  return (
    <div className="mx-auto w-full max-w-6xl p-3 pb-10 md:grid md:grid-cols-[minmax(0,1fr)_360px] md:items-start md:gap-6 md:p-5">
      <input ref={fileInput} type="file" accept="video/*" multiple className="hidden" onChange={(e) => void addVideos(e)} />
      <input ref={importInput} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void importProject(e)} />
      <input ref={dataInput} type="file" accept="application/json,.json,text/csv,.csv" className="hidden" onChange={(e) => void importData(e)} />

      {/* Video and tagging */}
      <div className="md:sticky md:top-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <input value={project.title} onChange={(e) => update((p) => ({ ...p, title: e.target.value }))} aria-label="Analysis name"
            className="min-w-0 flex-1 border-0 border-b border-transparent bg-transparent text-sm font-semibold text-neutral-200 focus:border-neutral-600 focus:outline-none" />
          {project.sources.length > 1 && (
            <select value={activeSourceId ?? ""} onChange={(e) => { setActiveSourceId(e.target.value); setViewZoom(NO_ZOOM) }} aria-label="Video"
              className="max-w-[45%] rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-xs text-neutral-200">
              {project.sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <button type="button" onClick={() => fileInput.current?.click()} className="rounded-lg border border-neutral-700 px-2.5 py-1 text-xs text-neutral-200 hover:bg-neutral-800">+ Video</button>
          <FirstTips />
        </div>

        {missing.length > 0 && (
          <div className="mb-2 rounded-lg border border-amber-700/50 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
            {missing.length === 1 ? "One match video isn't" : `${missing.length} match videos aren't`} on this device:{" "}
            {project.sources.filter((s) => missing.includes(s.id)).map((s) => s.name).join(", ")}.{" "}
            <button type="button" onClick={() => fileInput.current?.click()} className="font-semibold underline">Add it again to relink</button> (your tags are safe).
          </div>
        )}

        <Player ref={player} src={src} zoom={viewZoom} onZoom={setViewZoom} gestures={!drawOpen} fps={source?.fps}
          onFps={(fps) => { const id = activeSourceId; if (id) update((p) => ({ ...p, sources: p.sources.map((x) => (x.id === id ? { ...x, fps } : x)) })) }}
          markers={[...markers,
            ...project.freezes.filter((f) => f.sourceId === activeSourceId).map((f) => ({ id: `freeze:${f.id}`, time: f.time, color: "#e0f2fe", label: `Freeze ${f.seconds}s at ${formatClock(f.time)}` })),
            ...project.slowMos.filter((m) => m.sourceId === activeSourceId).map((m) => ({ id: `slow:${m.id}`, time: m.start, color: "#67e8f9", label: `Slow motion at ${formatClock(m.start)}` })),
            ...(drawOpen && selectedDrawing?.keys ? selectedDrawing.keys.map((k, i) => ({ id: `key:${i}`, time: k.t, color: "#ffffff", label: `Position ${i + 1} at ${formatClock(k.t, true)}` })) : [])]}
          overlay={<>
            <DrawingLayer drawings={shown} selectedId={drawOpen ? drawSelected : null} time={time} ghostId={tracing ? drawSelected : null} />
            {drawOpen && activeSourceId && (
              <DrawSurface sourceId={activeSourceId} time={time} tool={tool} color={color} visible={shown} selectedId={drawSelected}
                onSelect={setDrawSelected} onAdd={(d) => {
                  setDrawings([...project.drawings, d])
                  // A new ring (or spotlight, number, label) is selected straight away so "Auto-follow" shows.
                  if (d.kind === "circle" || d.kind === "spotlight" || d.kind === "number" || d.kind === "text") setDrawSelected(d.id)
                }} onChange={changeDrawing}
                tracing={tracing} onTrace={onTrace} onMessage={say}
                nextNumber={() => String(project.drawings.filter((d) => d.kind === "number" && d.sourceId === activeSourceId && d.start <= time + 0.01 && d.end >= time).length + 1)} />
            )}
          </>}
          range={selected && selected.sourceId === activeSourceId ? { start: selected.start, end: selected.end, color: catById.get(selected.categoryId)?.color ?? "#fff" } : null}
          onTime={onTime} onMarker={(id) => {
            if (id.startsWith("key:")) { const k = selectedDrawing?.keys?.[Number(id.slice(4))]; if (k) player.current?.seek(k.t); return }
            if (id.startsWith("freeze:") || id.startsWith("slow:")) { const [kind, rest] = id.split(":"); const at = kind === "freeze" ? project.freezes.find((f) => f.id === rest)?.time : project.slowMos.find((m) => m.id === rest)?.start; if (at != null) player.current?.seek(at); return }
            const t = project.tags.find((x) => x.id === id); if (t) selectTag(t)
          }}
          empty={
            <button type="button" onClick={() => fileInput.current?.click()} className="flex flex-col items-center gap-2 text-neutral-400">
              <span className="rounded-lg bg-yellow-500 px-4 py-2 text-sm font-bold text-black">+ Add match video</span>
              <span className="text-xs text-neutral-500">A full match or clips, e.g. downloaded from Veo. It stays on this device.</span>
            </button>
          } />

        {source && (
          <LaneTimeline tags={project.tags.filter((t) => t.sourceId === source.id)} categories={project.categories} duration={source.duration} time={time}
            selectedId={selectedId} filter={filterCats}
            onSelect={(t) => { setPanel("moments"); selectTag(t) }}
            onToggle={(id) => setFilterCats((f) => (f.length === 1 && f[0] === id ? [] : [id]))}
            onSeek={(t) => player.current?.seek(t)} />
        )}
        {source && (
          <DrawToolbar open={drawOpen} onToggle={() => openDrawing(!drawOpen)} tool={tool} setTool={(t) => { setTool(t); if (t !== "select") setDrawSelected(null) }}
            color={color} setColor={(c) => { setColor(c); if (selectedDrawing) setDrawings(project.drawings.map((d) => (d.id === selectedDrawing.id ? { ...d, color: c } : d))) }}
            canUndo={past.length > 0} canRedo={future.length > 0} onUndo={undo} onRedo={redo}
            selected={selectedDrawing} onDelete={() => { if (drawSelected) setDrawings(withoutDrawings(project.drawings, [drawSelected])); setDrawSelected(null) }}
            onClear={() => { if (shown.length) setDrawings(withoutDrawings(project.drawings, shown.map((d) => d.id))) }}
            players={project.players} onLabel={(text) => { if (selectedDrawing) update((p) => ({ ...p, drawings: p.drawings.map((d) => (d.id === selectedDrawing.id ? { ...d, label: text || undefined } : d)) })) }}
            onShowFor={showFor} onFollow={followSelected} onStopFollow={stopFollowing} onRemoveKey={removeKeyHere}
            tracing={tracing} onTraceToggle={toggleTrace} traceSpeed={traceSpeed} setTraceSpeed={setTraceSpeed}
            onStep={(s) => player.current?.skip(s)} auto={auto} onAutoFollow={() => void autoFollow()} onCancelAuto={() => autoAbort.current?.abort()} keyCount={selectedDrawing?.keys?.length ?? 0} atKey={!!selectedDrawing && hasKeyAt(selectedDrawing, time)}
            onFreeze={addFreeze} onSlowMo={addSlowMo} coaching={coaching} setCoaching={setCoaching} />
        )}
        {source && (project.freezes.some((f) => f.sourceId === source.id) || project.slowMos.some((m) => m.sourceId === source.id)) && (
          <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
            {project.freezes.filter((f) => f.sourceId === source.id).sort((a, b) => a.time - b.time).map((f) => (
              <span key={f.id} className="flex items-center gap-1 rounded-full border border-neutral-700 px-2 py-0.5 text-neutral-300">
                <button type="button" onClick={() => player.current?.seek(f.time)}>❄ {formatClock(f.time)}</button>
                <button type="button" onClick={() => update((p) => ({ ...p, freezes: p.freezes.map((x) => (x.id === f.id ? { ...x, seconds: x.seconds >= 8 ? 2 : x.seconds + 1 } : x)) }))} title="Change length" className="text-neutral-400">{f.seconds}s</button>
                <button type="button" onClick={() => update((p) => ({ ...p, freezes: p.freezes.filter((x) => x.id !== f.id) }))} aria-label="Remove freeze" className="text-neutral-500 hover:text-red-400">×</button>
              </span>
            ))}
            {project.slowMos.filter((m) => m.sourceId === source.id).sort((a, b) => a.start - b.start).map((m) => (
              <span key={m.id} className="flex items-center gap-1 rounded-full border border-neutral-700 px-2 py-0.5 text-neutral-300">
                <button type="button" onClick={() => player.current?.seek(m.start)}>🐢 {formatClock(m.start)}–{formatClock(m.end)}</button>
                <button type="button" onClick={() => update((p) => ({ ...p, slowMos: p.slowMos.map((x) => (x.id === m.id ? { ...x, rate: x.rate === 0.5 ? 0.25 : 0.5 } : x)) }))} title="Change speed" className="text-neutral-400">{m.rate}×</button>
                <button type="button" onClick={() => update((p) => ({ ...p, slowMos: p.slowMos.filter((x) => x.id !== m.id) }))} aria-label="Remove slow motion" className="text-neutral-500 hover:text-red-400">×</button>
              </span>
            ))}
          </div>
        )}

        {/* One-tap tagging */}
        <div className="mt-3">
          <p className="mb-1.5 text-[11px] text-neutral-500">Tap to tag the moment ({project.before}s before, {project.after}s after). Keys 1–9 work too.</p>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {project.categories.map((c, i) => (
              <button key={c.id} type="button" disabled={!source} onClick={() => tag(c.id)}
                className="flex items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-900 px-2 py-2 text-left text-[11px] font-semibold text-neutral-200 hover:bg-neutral-800 disabled:opacity-40">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden />
                <span className="min-w-0 flex-1 leading-tight">{c.name}</span>
                {i < 9 && <span className="hidden text-[9px] text-neutral-600 md:inline">{i + 1}</span>}
              </button>
            ))}
          </div>
          {status && <p className="mt-1.5 text-xs text-neutral-300" role="status">{status}</p>}
        </div>
      </div>

      {/* Moments, playlists and export */}
      <div className="mt-5 md:mt-0">
        <div className="mb-3 flex gap-1 rounded-xl border border-neutral-800 bg-neutral-900 p-1" role="tablist">
          {([["moments", `Moments (${project.tags.length})`], ["playlists", "Playlists"], ["review", "Review"], ["export", "Export"]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={panel === id} onClick={() => setPanel(id)}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${panel === id ? "bg-neutral-200 text-black" : "text-neutral-400 hover:text-neutral-200"}`}>{label}</button>
          ))}
        </div>
        {panel === "playlists" && (
          <PlaylistPanel playlists={project.playlists} activeId={activePlaylistId} setActiveId={setActivePlaylistId} tags={project.tags} categories={project.categories}
            onCreate={(name, fromShown) => { const pl = newPlaylist(name, fromShown ? visibleTags.map((t) => t.id) : []); update((p) => ({ ...p, playlists: [...p.playlists, pl] })); setActivePlaylistId(pl.id) }}
            onChange={changePlaylist} onDelete={(id) => { update((p) => ({ ...p, playlists: p.playlists.filter((x) => x.id !== id) })); setActivePlaylistId(null) }}
            onPlayItem={(t) => playClip(t)} />
        )}
        {panel === "review" && (
          <ReviewPanel project={project} onChange={(patch) => update((p) => ({ ...p, ...patch }))} onOpenTag={(t) => { setPanel("moments"); setSelectedId(null); selectTag(t) }} />
        )}
        {panel === "export" && (
          <div className="space-y-3">
            <label className="block text-xs text-neutral-300">
              Make a video of
              <select value={exportWhat} onChange={(e) => setExportWhat(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-xs text-neutral-200">
                <option value="shown">All moments shown ({visibleTags.length}) – full presentation</option>
                <option value="selected" disabled={!selected}>The selected moment{selected ? "" : " (open one first)"}</option>
                {project.playlists.map((pl) => <option key={pl.id} value={`playlist:${pl.id}`}>Playlist: {pl.name} ({pl.items.length})</option>)}
                {project.players.map((pl) => <option key={pl} value={`player:${pl}`}>Player review: {pl} ({project.tags.filter((t) => t.players.includes(pl)).length})</option>)}
              </select>
            </label>
            <ExportPanel reel={reel.props} fileName={exportChoice.name.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-") || "analysis"}
              problem={reel.missing.length ? "Add the match video again (it isn't on this device) to include all clips." : reel.props.segments.length === 0 ? "Nothing to export yet: tag some moments first." : undefined}
              onBefore={() => player.current?.pause()} />
            <button type="button" onClick={() => void saveStill()} disabled={!src} className="w-full rounded-lg border border-neutral-700 py-2 text-xs font-semibold text-neutral-200 hover:bg-neutral-800 disabled:opacity-40">📷 Save this frame with drawings (PNG)</button>
          </div>
        )}
        <div hidden={panel !== "moments"}>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-200">Tagged moments <span className="text-neutral-500">({visibleTags.length}{visibleTags.length !== project.tags.length ? ` of ${project.tags.length}` : ""})</span></h2>
          {project.players.length > 0 && (
            <select value={filterPlayer} onChange={(e) => setFilterPlayer(e.target.value)} aria-label="Filter by player"
              className="rounded-md border border-neutral-700 bg-neutral-900 px-1.5 py-1 text-[11px] text-neutral-200">
              <option value="">All players</option>
              {project.players.map((p) => <option key={p}>{p}</option>)}
            </select>
          )}
        </div>
        <div className="mb-2 flex flex-wrap gap-1" aria-label="Filter by category">
          {project.categories.filter((c) => project.tags.some((t) => t.categoryId === c.id)).map((c) => {
            const on = filterCats.includes(c.id)
            return (
              <button key={c.id} type="button" onClick={() => setFilterCats((f) => (on ? f.filter((x) => x !== c.id) : [...f, c.id]))}
                className={`rounded-full border px-2 py-0.5 text-[10px] ${on ? "text-black" : "border-neutral-700 text-neutral-400"}`}
                style={on ? { background: c.color, borderColor: c.color } : undefined}>
                {c.name} {project.tags.filter((t) => t.categoryId === c.id).length}
              </button>
            )
          })}
          {filterCats.length > 0 && <button type="button" onClick={() => setFilterCats([])} className="px-1 text-[10px] text-neutral-500 underline">Show all</button>}
        </div>

        <TagList tags={visibleTags} categories={project.categories} players={project.players} sources={project.sources}
          selectedId={selectedId} currentTime={time} onSelect={selectTag} onChange={changeTag} onDelete={deleteTag} onPlayClip={(t) => playClip(t)}
          viewZoom={isZoomed(viewZoom) ? viewZoom : null}
          onAddToPlaylist={addToPlaylist} playlistName={activePlaylist?.name} recordingId={recordingId} onRecord={(t) => void startRecording(t)} onRemoveCommentary={removeCommentary} />

        <MoreOptions label="Analysis settings">
          <div className="flex items-center gap-2 text-xs text-neutral-300">
            Clip: <input type="number" min={0} max={60} value={project.before} onChange={(e) => update((p) => ({ ...p, before: Math.max(0, Number(e.target.value) || 0) }))} className={num} aria-label="Seconds before" /> s before,
            <input type="number" min={0} max={60} value={project.after} onChange={(e) => update((p) => ({ ...p, after: Math.max(0, Number(e.target.value) || 0) }))} className={num} aria-label="Seconds after" /> s after
          </div>
          <label className="block text-xs text-neutral-300">
            Squad (one name per line, first names for youth teams)
            <textarea rows={3} value={project.players.join("\n")} onChange={(e) => update((p) => ({ ...p, players: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean) }))}
              className="mt-1 w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1.5 text-xs text-white" />
          </label>
          {source && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-300">
              Second half starts: <b className="tabular-nums">{project.halfTime[source.id] != null ? formatClock(project.halfTime[source.id]) : "not set"}</b>
              <button type="button" onClick={() => update((p) => ({ ...p, halfTime: { ...p.halfTime, [source.id]: time } }))} className="rounded-md border border-neutral-700 px-2 py-0.5 hover:bg-neutral-800">Set to {formatClock(time)}</button>
            </div>
          )}
          <div>
            <p className="mb-1 text-xs text-neutral-300">Categories</p>
            <div className="mb-1.5 flex flex-wrap gap-1">
              {project.categories.map((c) => (
                <span key={c.id} className="flex items-center gap-1 rounded-full border border-neutral-700 px-2 py-0.5 text-[10px] text-neutral-300">
                  <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />{c.name}
                  {!c.builtIn && <button type="button" onClick={() => update((p) => removeCategory(p, c.id))} aria-label={`Remove ${c.name}`} className="text-neutral-500 hover:text-red-400">×</button>}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <input value={newCat.name} onChange={(e) => setNewCat((n) => ({ ...n, name: e.target.value }))} placeholder="New category" className="min-w-0 flex-1 rounded-md border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-white" />
              <select value={newCat.color} onChange={(e) => setNewCat((n) => ({ ...n, color: e.target.value }))} aria-label="Colour" className="rounded-md border border-neutral-700 bg-neutral-900 px-1 py-1 text-xs" style={{ color: newCat.color }}>
                {CATEGORY_COLOURS.map((c) => <option key={c} value={c} style={{ color: c }}>●</option>)}
              </select>
              <button type="button" onClick={() => { update((p) => addCategory(p, newCat.name, newCat.color)); setNewCat((n) => ({ ...n, name: "" })) }} className="rounded-md border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">Add</button>
            </div>
          </div>
          <div className="space-y-1.5 border-t border-neutral-800 pt-2.5">
            <p className="text-xs text-neutral-300">Import from other tools</p>
            <p className="text-[11px] text-neutral-500">Match details and squad (ClubOS), or events from Veo, a spreadsheet or another analysis tool (CSV or JSON). Imports only add; nothing is sent anywhere.</p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-300">
              Event times start at
              <input type="number" min={0} step={1} value={kickoff} onChange={(e) => setKickoff(Math.max(0, Number(e.target.value) || 0))} className={num} aria-label="Video time of kick-off in seconds" /> s of this video
              <button type="button" onClick={() => setKickoff(Math.round(time))} className="rounded-md border border-neutral-700 px-2 py-0.5 hover:bg-neutral-800">Use {formatClock(time)} (kick-off)</button>
            </div>
            <button type="button" onClick={() => dataInput.current?.click()} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800">Import match details or events…</button>
          </div>
          <div className="border-t border-neutral-800 pt-2.5">
            <p className="mb-1 text-xs text-neutral-300">My analyses</p>
            <ul className="space-y-1">
              {listAnalyses().map((e) => (
                <li key={e.id} className="flex items-center gap-2 text-[11px]">
                  <button type="button" disabled={e.id === project.id} onClick={() => { const p = loadAnalysisById(e.id); if (p) switchTo(p) }}
                    className={`min-w-0 flex-1 truncate text-left ${e.id === project.id ? "font-semibold text-yellow-400" : "text-neutral-300 hover:underline"}`}>{e.title}</button>
                  <span className="shrink-0 text-neutral-500">{e.moments} · {new Date(e.updatedAt).toLocaleDateString()}</span>
                  {e.id !== project.id && <button type="button" onClick={() => { if (window.confirm(`Delete “${e.title}”? Its tags and notes are removed from this device.`)) { deleteAnalysis(e.id); say("Deleted") } }} aria-label={`Delete ${e.title}`} className="text-neutral-600 hover:text-red-400">×</button>}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-neutral-800 pt-2.5">
            <button type="button" onClick={exportProject} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800">Export analysis file</button>
            <button type="button" onClick={() => importInput.current?.click()} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800">Open analysis file</button>
            <button type="button" onClick={startNew} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800">New analysis</button>
          </div>
          <p className="text-[11px] text-neutral-500">Saved automatically on this device. Files hold your tags and notes, not the video, so they're small and private.</p>
        </MoreOptions>
        </div>
      </div>
    </div>
  )
}

const num = "w-14 rounded-md border border-neutral-700 bg-neutral-800 px-1.5 py-0.5 text-xs text-white"
