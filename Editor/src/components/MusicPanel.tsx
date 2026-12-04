import type { MusicState } from "../lib/projectFile"
import { MusicSearch } from "./MusicSearch"
import { Field, MoreOptions, NumberInput } from "./ui"
import { inputClass } from "./uiClasses"

type Props = {
  music: MusicState
  setMusic: (patch: Partial<MusicState>) => void
  onPickFile: () => void
  onRemove: () => void
  onLibraryTrack: (track: { name: string; url: string }) => void
}

export function MusicPanel({ music, setMusic, onPickFile, onRemove, onLibraryTrack }: Props) {
  return (
    <div className="mt-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-neutral-200">Music</h2>
        {music.track && <span className="truncate text-xs text-neutral-400">{music.track.name}</span>}
      </div>
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="mb-3 flex items-center gap-3">
          <button type="button" onClick={onPickFile} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs hover:bg-neutral-700">
            {music.track ? "Change track" : "Upload music"}
          </button>
          {music.track && <button type="button" onClick={onRemove} className="text-xs text-neutral-500 hover:text-red-400">Remove</button>}
        </div>
        <div className="mb-3">
          <MusicSearch onSelectTrack={onLibraryTrack} />
        </div>
        {music.track && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2 sm:col-span-3">
              <Field label={`Volume · ${Math.round(music.volume * 100)}%`}>
                <input type="range" min={0} max={1} step={0.05} value={music.volume}
                  onChange={(e) => setMusic({ volume: parseFloat(e.target.value) })} className="h-2 w-full accent-yellow-500" />
              </Field>
            </div>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={music.clipAudioOn} onChange={(e) => setMusic({ clipAudioOn: e.target.checked })} className="h-3.5 w-3.5 rounded accent-yellow-500" />
              <span className="text-xs text-neutral-300">Keep the clips' own sound</span>
            </label>
            <div className="col-span-2 sm:col-span-3">
              <MoreOptions label="Music timing">
                <div className="grid grid-cols-2 gap-3">
            <Field label="Start in reel (s)"><NumberInput value={music.startInReel} min={0} onChange={(v) => setMusic({ startInReel: v })} /></Field>
            <Field label="Start in track (s)"><NumberInput value={music.startInTrack} min={0} onChange={(v) => setMusic({ startInTrack: v })} /></Field>
            <Field label="Fade out (s)"><NumberInput value={music.fadeOutDuration} min={0} onChange={(v) => setMusic({ fadeOutDuration: v })} /></Field>
            <Field label="End in reel (s) · optional">
              <input type="number" min={0} step={0.5} value={music.endInReel} placeholder="Play through" className={inputClass}
                onChange={(e) => {
                  const raw = e.target.value
                  if (raw === "") setMusic({ endInReel: "" })
                  else { const v = parseFloat(raw); if (Number.isFinite(v) && v >= 0) setMusic({ endInReel: v }) }
                }} />
            </Field>
                </div>
              </MoreOptions>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
