import type { Clip } from "../types"

type Props = {
  clips: Clip[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export function ClipList({ clips, selectedId, onSelect }: Props) {
  if (clips.length === 0) {
    return <div className="rounded-xl border border-dashed border-neutral-700 bg-neutral-900 p-4 text-xs text-neutral-500">No clips yet. Add match footage above, or drop video files anywhere on the page.</div>
  }
  return (
    <div className="space-y-2">
      {clips.map((clip) => (
        <button key={clip.id} type="button" onClick={() => onSelect(clip.id)}
          className={`w-full overflow-hidden rounded-xl border text-left transition-colors ${selectedId === clip.id ? "border-yellow-500 bg-neutral-800" : "border-neutral-800 bg-neutral-900 hover:border-neutral-600"}`}>
          {clip.thumbnail ? (
            <img src={clip.thumbnail} className="h-16 w-full object-cover" alt={clip.name} />
          ) : (
            <div className="flex h-16 w-full items-center justify-center bg-neutral-800 text-xs text-neutral-500">{clip.url ? "No preview" : "Missing: add the file again"}</div>
          )}
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="truncate text-xs font-medium text-neutral-200">{clip.name}</p>
            <div className="ml-1 flex shrink-0 items-center gap-1">
              {clip.role === "intro" && <span className="rounded bg-blue-500/20 px-1 text-[9px] font-semibold text-blue-400">Intro</span>}
              {clip.role === "outro" && <span className="rounded bg-purple-500/20 px-1 text-[9px] font-semibold text-purple-400">Outro</span>}
            </div>
          </div>
        </button>
      ))}
    </div>
  )
}
