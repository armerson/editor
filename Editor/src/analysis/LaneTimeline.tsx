// One row per category, like the code windows in pro analysis tools: see
// where moments cluster, tap a block to open it, tap a name to filter.
import type { Category, Tag } from "./model"

type Props = {
  tags: Tag[]
  categories: Category[]
  duration: number
  time: number
  selectedId: string | null
  filter: string[]
  onSelect: (t: Tag) => void
  onToggle: (categoryId: string) => void
  onSeek: (t: number) => void
}

export function LaneTimeline({ tags, categories, duration, time, selectedId, filter, onSelect, onToggle, onSeek }: Props) {
  const lanes = categories.filter((c) => tags.some((t) => t.categoryId === c.id))
  if (!duration || lanes.length === 0) return null
  const pct = (t: number) => `${Math.min(100, Math.max(0, (t / duration) * 100))}%`
  return (
    <div className="mt-2 rounded-lg border border-neutral-800 bg-neutral-950/60 p-1.5" aria-label="Moments by category">
      {lanes.map((c) => {
        const off = filter.length > 0 && !filter.includes(c.id)
        const mine = tags.filter((t) => t.categoryId === c.id)
        return (
          <div key={c.id} className={`flex items-center gap-1.5 ${off ? "opacity-35" : ""}`}>
            <button type="button" onClick={() => onToggle(c.id)} title={`Show only ${c.name} (tap again to show all)`}
              className="flex w-20 shrink-0 items-center gap-1 truncate py-0.5 text-left text-[10px] text-neutral-300 sm:w-28">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />
              <span className="truncate">{c.name}</span>
              <span className="shrink-0 text-neutral-500">{mine.length}</span>
            </button>
            <div className="relative h-4 flex-1 cursor-pointer rounded-sm bg-neutral-900"
              onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSeek(((e.clientX - r.left) / r.width) * duration) }}>
              {mine.map((t) => (
                <button key={t.id} type="button" aria-label={`${c.name} at ${Math.floor(t.time / 60)}:${String(Math.floor(t.time % 60)).padStart(2, "0")}`}
                  onClick={(e) => { e.stopPropagation(); onSelect(t) }}
                  className={`absolute inset-y-0.5 rounded-[2px] ${t.id === selectedId ? "ring-2 ring-white" : ""}`}
                  style={{ left: pct(t.start), width: `max(4px, calc(${pct(t.end)} - ${pct(t.start)}))`, background: c.color }} />
              ))}
              <div className="pointer-events-none absolute inset-y-0 w-px bg-white/80" style={{ left: pct(time) }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
