// Tagged moments: a compact list, with the selected one opened for editing
// (category, players, coaching note, clip start and end).
import type { AnalysisSource, Category, Tag } from "./model"
import { formatClock, setTagBound } from "./model"

type Props = {
  tags: Tag[]
  categories: Category[]
  players: string[]
  sources: AnalysisSource[]
  selectedId: string | null
  currentTime: number
  onSelect: (tag: Tag) => void
  onChange: (tag: Tag) => void
  onDelete: (id: string) => void
  onPlayClip: (tag: Tag) => void
  onAddToPlaylist: (tag: Tag) => void
  playlistName?: string
  recordingId: string | null
  onRecord: (tag: Tag) => void
  onRemoveCommentary: (tag: Tag) => void
  /** The player's current zoom, if zoomed in. */
  viewZoom?: { scale: number; x: number; y: number } | null
}

const UNCATEGORISED: Category = { id: "", name: "Uncategorised", color: "#737373" }

export function TagList({ tags, categories, players, sources, selectedId, currentTime, onSelect, onChange, onDelete, onPlayClip, onAddToPlaylist, playlistName, recordingId, onRecord, onRemoveCommentary, viewZoom }: Props) {
  const cat = (id: string) => categories.find((c) => c.id === id) ?? UNCATEGORISED
  const duration = (t: Tag) => sources.find((s) => s.id === t.sourceId)?.duration ?? 0
  if (tags.length === 0) return <p className="rounded-xl border border-dashed border-neutral-800 p-4 text-center text-xs text-neutral-500">No tagged moments yet. Play the match and tap a category as things happen.</p>

  return (
    <ol className="space-y-1.5">
      {tags.map((t) => {
        const c = cat(t.categoryId)
        const open = t.id === selectedId
        return (
          <li key={t.id} className={`rounded-lg border ${open ? "border-neutral-600 bg-neutral-900" : "border-neutral-800 bg-neutral-900/50"}`}>
            <button type="button" onClick={() => onSelect(t)} className="flex w-full items-center gap-2 px-2.5 py-2 text-left">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden />
              <span className="w-12 shrink-0 text-xs tabular-nums text-neutral-400">{formatClock(t.time)}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-neutral-200">
                {c.name}{t.players.length ? ` · ${t.players.join(", ")}` : ""}{t.note ? ` · ${t.note}` : ""}
              </span>
              {t.commentary && <span className="shrink-0 text-[10px]" title="Has voice-over">🎙</span>}
              <span className="shrink-0 text-[10px] tabular-nums text-neutral-500">{Math.round(t.end - t.start)}s</span>
            </button>
            {open && (
              <div className="space-y-2.5 border-t border-neutral-800 p-2.5">
                <div className="flex flex-wrap gap-1">
                  {categories.map((k) => (
                    <button key={k.id} type="button" onClick={() => onChange({ ...t, categoryId: k.id })}
                      className={`rounded-full border px-2 py-0.5 text-[11px] ${k.id === t.categoryId ? "text-black" : "border-neutral-700 text-neutral-300"}`}
                      style={k.id === t.categoryId ? { background: k.color, borderColor: k.color } : undefined}>{k.name}</button>
                  ))}
                </div>
                {players.length > 0 && (
                  <div className="flex flex-wrap gap-1" aria-label="Players">
                    {players.map((p) => {
                      const on = t.players.includes(p)
                      return (
                        <button key={p} type="button" onClick={() => onChange({ ...t, players: on ? t.players.filter((x) => x !== p) : [...t.players, p] })}
                          className={`rounded-md px-2 py-0.5 text-[11px] ${on ? "bg-neutral-200 text-black" : "border border-neutral-700 text-neutral-400"}`}>{p}</button>
                      )
                    })}
                  </div>
                )}
                <textarea value={t.note} onChange={(e) => onChange({ ...t, note: e.target.value })} rows={2} placeholder="Coaching note (what to look for, what to do differently)…"
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1.5 text-xs text-white placeholder-neutral-500" />
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-neutral-400">Clip {formatClock(t.start, true)} – {formatClock(t.end, true)}</span>
                  <button type="button" onClick={() => onChange(setTagBound(t, "start", currentTime, duration(t)))} className={small} title="Start the clip at the current position ([)">Start here</button>
                  <button type="button" onClick={() => onChange(setTagBound(t, "end", currentTime, duration(t)))} className={small} title="End the clip at the current position (])">End here</button>
                  <button type="button" onClick={() => onChange(setTagBound(t, "start", t.start - 1, duration(t)))} className={small} aria-label="Start 1 second earlier">−1s</button>
                  <button type="button" onClick={() => onChange(setTagBound(t, "end", t.end + 1, duration(t)))} className={small} aria-label="End 1 second later">+1s</button>
                  <button type="button" onClick={() => onPlayClip(t)} className={`${small} border-yellow-600 text-yellow-400`}>▶ Play clip</button>
                  <button type="button" onClick={() => onDelete(t.id)} className={`${small} ml-auto border-red-900 text-red-400`}>Delete</button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <button type="button" onClick={() => onAddToPlaylist(t)} className={small}>+ Playlist{playlistName ? ` “${playlistName}”` : ""}</button>
                  <button type="button" onClick={() => onRecord(t)} className={`${small} ${recordingId === t.id ? "border-red-600 bg-red-600 text-white" : ""}`}
                    title="Plays the clip (with freezes and slow motion) while you talk">
                    {recordingId === t.id ? "■ Stop recording" : t.commentary ? "🎙 Re-record voice-over" : "🎙 Record voice-over"}
                  </button>
                  {viewZoom && <button type="button" onClick={() => onChange({ ...t, zoom: viewZoom })} className={small} title="The video zooms in like this for the whole clip">🔍 Use this zoom ({viewZoom.scale.toFixed(1)}×)</button>}
                  {t.zoom && <button type="button" onClick={() => onChange({ ...t, zoom: undefined })} className={`${small} text-neutral-400`}>Remove zoom ({t.zoom.scale.toFixed(1)}×)</button>}
                  {t.commentary && recordingId !== t.id && <button type="button" onClick={() => onRemoveCommentary(t)} className={`${small} text-neutral-400`}>Remove voice-over ({Math.round(t.commentary.seconds)}s)</button>}
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

const small = "rounded-md border border-neutral-700 px-2 py-0.5 text-neutral-200 hover:bg-neutral-800"
