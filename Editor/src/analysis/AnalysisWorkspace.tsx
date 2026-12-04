// QuickCut Analysis workspace (phase 1): load match footage, tag moments
// with one tap, adjust clips, filter, and keep everything on this device.
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react"
import { Player, type PlayerApi } from "./Player"
import { TagList } from "./TagList"
import {
  CATEGORY_COLOURS, addCategory, createTag, filterTags, formatClock, matchSource, newProject, parseAnalysisProject, removeCategory, setTagBound,
  type AnalysisProject, type AnalysisSource, type Tag,
} from "./model"
import { loadAnalysis, loadSourceFile, saveAnalysis, storeSourceFile } from "./storage"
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
  const [newCat, setNewCat] = useState({ name: "", color: CATEGORY_COLOURS[6] })
  const player = useRef<PlayerApi | null>(null)
  const fileInput = useRef<HTMLInputElement | null>(null)
  const importInput = useRef<HTMLInputElement | null>(null)
  const clipEnd = useRef<number | null>(null)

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
      if (live) { setUrls((u) => ({ ...found, ...u })); setMissing(gone) }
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
    if (t.sourceId !== activeSourceId) setActiveSourceId(t.sourceId)
    window.setTimeout(() => player.current?.seek(t.time), t.sourceId !== activeSourceId ? 300 : 0)
  }

  function playClip(t: Tag) {
    if (t.sourceId !== activeSourceId) setActiveSourceId(t.sourceId)
    clipEnd.current = t.end
    window.setTimeout(() => { player.current?.seek(t.start); player.current?.play() }, t.sourceId !== activeSourceId ? 300 : 0)
  }

  function onTime(t: number) {
    setTime(t)
    if (clipEnd.current != null && t >= clipEnd.current) { player.current?.pause(); clipEnd.current = null }
  }

  // Keyboard: space, ←/→, , and . (frames), 1–9 tag, F fullscreen, [ ] clip bounds.
  const keys = useRef({ tag, selected, source })
  keys.current = { tag, selected, source }
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return
      const p = player.current
      if (!p) return
      const k = keys.current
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
    if (!window.confirm("Open this analysis? It replaces the one on screen (export that first if you want to keep it).")) return
    setUrls({}); setSelectedId(null); setProject(p); setActiveSourceId(p.sources[0]?.id ?? null)
    say("Analysis opened. Add the match video if it asks to be relinked.")
  }

  function startNew() {
    if (!window.confirm("Start a new analysis? Export this one first if you want to keep it.")) return
    const p = newProject()
    setUrls({}); setSelectedId(null); setProject(p); setActiveSourceId(null); setMissing([])
  }

  return (
    <div className="mx-auto w-full max-w-6xl p-3 pb-10 md:grid md:grid-cols-[minmax(0,1fr)_360px] md:items-start md:gap-6 md:p-5">
      <input ref={fileInput} type="file" accept="video/*" multiple className="hidden" onChange={(e) => void addVideos(e)} />
      <input ref={importInput} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void importProject(e)} />

      {/* Video and tagging */}
      <div className="md:sticky md:top-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <input value={project.title} onChange={(e) => update((p) => ({ ...p, title: e.target.value }))} aria-label="Analysis name"
            className="min-w-0 flex-1 border-0 border-b border-transparent bg-transparent text-sm font-semibold text-neutral-200 focus:border-neutral-600 focus:outline-none" />
          {project.sources.length > 1 && (
            <select value={activeSourceId ?? ""} onChange={(e) => setActiveSourceId(e.target.value)} aria-label="Video"
              className="max-w-[45%] rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-xs text-neutral-200">
              {project.sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <button type="button" onClick={() => fileInput.current?.click()} className="rounded-lg border border-neutral-700 px-2.5 py-1 text-xs text-neutral-200 hover:bg-neutral-800">+ Video</button>
        </div>

        {missing.length > 0 && (
          <div className="mb-2 rounded-lg border border-amber-700/50 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
            {missing.length === 1 ? "One match video isn't" : `${missing.length} match videos aren't`} on this device:{" "}
            {project.sources.filter((s) => missing.includes(s.id)).map((s) => s.name).join(", ")}.{" "}
            <button type="button" onClick={() => fileInput.current?.click()} className="font-semibold underline">Add it again to relink</button> (your tags are safe).
          </div>
        )}

        <Player ref={player} src={src} markers={markers}
          range={selected && selected.sourceId === activeSourceId ? { start: selected.start, end: selected.end, color: catById.get(selected.categoryId)?.color ?? "#fff" } : null}
          onTime={onTime} onMarker={(id) => { const t = project.tags.find((x) => x.id === id); if (t) selectTag(t) }}
          empty={
            <button type="button" onClick={() => fileInput.current?.click()} className="flex flex-col items-center gap-2 text-neutral-400">
              <span className="rounded-lg bg-yellow-500 px-4 py-2 text-sm font-bold text-black">+ Add match video</span>
              <span className="text-xs text-neutral-500">A full match or clips, e.g. downloaded from Veo. It stays on this device.</span>
            </button>
          } />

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

      {/* Tagged moments */}
      <div className="mt-5 md:mt-0">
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
          selectedId={selectedId} currentTime={time} onSelect={selectTag} onChange={changeTag} onDelete={deleteTag} onPlayClip={playClip} />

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
          <div className="flex flex-wrap gap-2 border-t border-neutral-800 pt-2.5">
            <button type="button" onClick={exportProject} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800">Export analysis file</button>
            <button type="button" onClick={() => importInput.current?.click()} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800">Open analysis file</button>
            <button type="button" onClick={startNew} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800">New analysis</button>
          </div>
          <p className="text-[11px] text-neutral-500">Saved automatically on this device. Files hold your tags and notes, not the video, so they're small and private.</p>
        </MoreOptions>
      </div>
    </div>
  )
}

const num = "w-14 rounded-md border border-neutral-700 bg-neutral-800 px-1.5 py-0.5 text-xs text-white"
