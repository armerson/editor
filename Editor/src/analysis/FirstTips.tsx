// A short how-it-works card, shown the first time someone opens Analysis
// (and again from "How it works" whenever they like).
import { useState } from "react"

const KEY = "quickcut-analysis-tips-seen"

const STEPS: { icon: string; title: string; text: string }[] = [
  { icon: "🎬", title: "Add the match", text: "Pick the video from your phone. It stays on your device; nothing is uploaded." },
  { icon: "🏷", title: "Tag moments", text: "Play it and tap a category (chances, pressing, set pieces…) as things happen." },
  { icon: "✏️", title: "Draw and trace", text: "Tap Draw: arrows, rings and links. Select a ring and Trace to make it follow a player." },
  { icon: "📤", title: "Share", text: "Add moments to a playlist, record a voice-over, and export a video for the team." },
]

export function FirstTips() {
  const [open, setOpen] = useState(() => { try { return !localStorage.getItem(KEY) } catch { return false } })
  const close = () => { setOpen(false); try { localStorage.setItem(KEY, "1") } catch { /* private mode */ } }
  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="text-[11px] text-neutral-500 underline-offset-2 hover:text-neutral-300 hover:underline">How it works</button>
  }
  return (
    <div role="dialog" aria-label="How QuickCut Analysis works" className="mb-3 w-full rounded-xl border border-yellow-700/40 bg-yellow-500/5 p-3">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-sm font-bold text-yellow-300">How it works</h2>
        <button type="button" onClick={close} className="ml-auto rounded-lg bg-yellow-500 px-3 py-1 text-xs font-bold text-black hover:bg-yellow-400">Got it</button>
      </div>
      <ol className="grid gap-2 sm:grid-cols-2">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-2 text-xs text-neutral-300">
            <span className="text-lg leading-none" aria-hidden>{s.icon}</span>
            <span><b className="text-neutral-100">{i + 1}. {s.title}.</b> {s.text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
