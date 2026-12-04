// Coaching playlists: pick tagged moments, put them in order, give them
// titles and notes for the review video.
import { DndContext, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { formatClock, type Category, type Playlist, type PlaylistItem, type Tag } from "./model"

type Props = {
  playlists: Playlist[]
  activeId: string | null
  setActiveId: (id: string | null) => void
  tags: Tag[]
  categories: Category[]
  onCreate: (name: string, fromShown: boolean) => void
  onChange: (p: Playlist) => void
  onDelete: (id: string) => void
  onPlayItem: (tag: Tag) => void
}

const SUGGESTIONS = ["Defensive mistakes", "Successful pressing", "Set-piece review", "Positive team performance", "For next training session"]

function Item({ item, tag, cat, onChange, onRemove, onPlay }: { item: PlaylistItem; tag?: Tag; cat?: Category; onChange: (i: PlaylistItem) => void; onRemove: () => void; onPlay: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id })
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1 }} className="rounded-lg border border-neutral-800 bg-neutral-900 p-2">
      <div className="flex items-center gap-2">
        <button type="button" {...attributes} {...listeners} aria-label="Drag to reorder" className="cursor-grab touch-none px-1 text-neutral-500">⠿</button>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: cat?.color ?? "#737373" }} />
        <input value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} placeholder={cat?.name ?? "Title"} aria-label="Clip title"
          className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-semibold text-neutral-200 focus:border-neutral-600 focus:outline-none" />
        <button type="button" onClick={onPlay} disabled={!tag} className="text-[11px] text-yellow-400 disabled:opacity-40" title="Play this clip">{tag ? formatClock(tag.time) : "gone"} ▶</button>
        <button type="button" onClick={onRemove} aria-label="Remove from playlist" className="px-1 text-neutral-500 hover:text-red-400">×</button>
      </div>
      <input value={item.note} onChange={(e) => onChange({ ...item, note: e.target.value })} placeholder={tag?.note || "Note for the players (shown on the title card)"} aria-label="Clip note"
        className="mt-1 w-full rounded border border-neutral-800 bg-neutral-950 px-2 py-1 text-[11px] text-neutral-300 placeholder-neutral-600" />
    </li>
  )
}

export function PlaylistPanel({ playlists, activeId, setActiveId, tags, categories, onCreate, onChange, onDelete, onPlayItem }: Props) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }))
  const active = playlists.find((p) => p.id === activeId) ?? null
  const tagById = new Map(tags.map((t) => [t.id, t]))
  const catById = new Map(categories.map((c) => [c.id, c]))

  const onDragEnd = (e: DragEndEvent) => {
    if (!active || !e.over || e.active.id === e.over.id) return
    const from = active.items.findIndex((i) => i.id === e.active.id)
    const to = active.items.findIndex((i) => i.id === e.over!.id)
    if (from >= 0 && to >= 0) onChange({ ...active, items: arrayMove(active.items, from, to) })
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {playlists.map((p) => (
          <button key={p.id} type="button" onClick={() => setActiveId(p.id)}
            className={`rounded-full px-2.5 py-1 text-[11px] ${p.id === activeId ? "bg-neutral-200 text-black" : "border border-neutral-700 text-neutral-300"}`}>{p.name} ({p.items.length})</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => { const n = window.prompt("Playlist name", SUGGESTIONS[playlists.length % SUGGESTIONS.length]); if (n?.trim()) onCreate(n.trim(), false) }}
          className="rounded-lg border border-neutral-700 px-2.5 py-1 text-xs hover:bg-neutral-800">+ New playlist</button>
        <button type="button" onClick={() => { const n = window.prompt("Playlist name", "Review"); if (n?.trim()) onCreate(n.trim(), true) }}
          className="rounded-lg border border-neutral-700 px-2.5 py-1 text-xs hover:bg-neutral-800">+ From the moments shown</button>
      </div>
      {!active ? (
        <p className="text-xs text-neutral-500">Group moments into a short review: e.g. “Successful pressing” or “For next training session”. Open a moment and tap “+ Playlist” to add it.</p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input value={active.name} onChange={(e) => onChange({ ...active, name: e.target.value })} aria-label="Playlist name"
              className="min-w-0 flex-1 border-0 border-b border-neutral-800 bg-transparent text-sm font-semibold text-neutral-200 focus:border-neutral-600 focus:outline-none" />
            <button type="button" onClick={() => { if (window.confirm(`Delete “${active.name}”? The tagged moments stay.`)) onDelete(active.id) }} className="text-[11px] text-red-400">Delete</button>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] text-neutral-300">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={active.titles} onChange={(e) => onChange({ ...active, titles: e.target.checked })} className="accent-yellow-500" /> Title card before each clip</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={active.transition === "fade"} onChange={(e) => onChange({ ...active, transition: e.target.checked ? "fade" : "cut" })} className="accent-yellow-500" /> Fade between clips</label>
          </div>
          {active.items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-neutral-800 p-3 text-center text-xs text-neutral-500">Empty. Open a tagged moment and tap “+ Playlist”.</p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={active.items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                <ol className="space-y-1.5">
                  {active.items.map((item) => {
                    const tag = tagById.get(item.tagId)
                    return <Item key={item.id} item={item} tag={tag} cat={tag ? catById.get(tag.categoryId) : undefined}
                      onChange={(i) => onChange({ ...active, items: active.items.map((x) => (x.id === i.id ? i : x)) })}
                      onRemove={() => onChange({ ...active, items: active.items.filter((x) => x.id !== item.id) })}
                      onPlay={() => tag && onPlayItem(tag)} />
                  })}
                </ol>
              </SortableContext>
            </DndContext>
          )}
        </div>
      )}
    </div>
  )
}
