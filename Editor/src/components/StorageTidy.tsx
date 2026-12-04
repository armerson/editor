// Copies of clips are kept in the browser so a reel survives a reload. Old
// reels' clips pile up (camera files are big), so this frees that space.
import { useState } from "react"
import { idbDelete, idbKeys } from "../idb"
import { protectedAnalysisKeys } from "../analysis/storage"

type Props = { keep: string[]; onDone: (message: string) => void }

const mb = (bytes: number) => `${Math.round(bytes / 1e6).toLocaleString()} MB`

export function StorageTidy({ keep, onDone }: Props) {
  const [busy, setBusy] = useState(false)
  const [usage, setUsage] = useState<string | null>(null)

  const check = async () => {
    const est = await navigator.storage?.estimate?.().catch(() => undefined)
    setUsage(est?.usage != null ? `${mb(est.usage)} used on this device` : "")
  }

  const tidy = async () => {
    setBusy(true)
    try {
      // Also keep match videos the saved analysis project uses.
      const keepSet = new Set([...keep, ...protectedAnalysisKeys()])
      const old = (await idbKeys()).filter((k) => !keepSet.has(k))
      for (const k of old) await idbDelete(k)
      onDone(old.length ? `Removed ${old.length} old clip${old.length === 1 ? "" : "s"} from this device` : "Nothing to remove")
      await check()
    } catch {
      onDone("Couldn't tidy up storage")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="border-t border-neutral-800 pt-2.5">
      <p className="mb-2 text-[11px] text-neutral-500">Clips are kept on this device so your reel survives a reload. Remove the ones from older reels to free up space.</p>
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy} onClick={() => void tidy()} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800 disabled:opacity-50">
          {busy ? "Removing…" : "Free up space"}
        </button>
        {usage === null ? <button type="button" onClick={() => void check()} className="text-[11px] text-neutral-500 underline">How much is used?</button> : <span className="text-[11px] text-neutral-500">{usage}</span>}
      </div>
    </div>
  )
}
