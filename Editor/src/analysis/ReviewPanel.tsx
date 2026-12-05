// The match review: counts of tagged moments (clearly labelled as such),
// positives and improvements, players, halves, plus the coach's own
// observations and training priorities. Print, CSV and JSON.
import { formatClock, type AnalysisProject, type Tag } from "./model"
import { reportJson, summarise, tagsCsv } from "./summary"

type Props = { project: AnalysisProject; onChange: (patch: Partial<AnalysisProject>) => void; onOpenTag: (t: Tag) => void }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)

function download(name: string, text: string, type: string) {
  const a = document.createElement("a")
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** A plain printable page (opens in a new tab with the print dialog). */
function printReport(p: AnalysisProject) {
  const s = summarise(p)
  const cat = new Map(p.categories.map((c) => [c.id, c.name]))
  const moment = (t: Tag) => `<li><b>${formatClock(t.time)}</b> ${esc(cat.get(t.categoryId) ?? "")}${t.players.length ? ` · ${esc(t.players.join(", "))}` : ""}${t.note ? ` — ${esc(t.note)}` : ""}</li>`
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(p.title)} – match review</title>
<style>body{font:14px/1.5 system-ui,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px}h1{font-size:22px;margin:0}h2{font-size:15px;margin:22px 0 6px;border-bottom:1px solid #ddd;padding-bottom:3px}
table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:3px 6px;border-bottom:1px solid #eee}.muted{color:#666;font-size:12px}.box{border:1px solid #ccc;border-radius:6px;padding:8px 10px;white-space:pre-wrap}@media print{button{display:none}}</style></head><body>
<button onclick="print()">Print</button>
<h1>${esc(p.title)}</h1><p class="muted">Match review · ${new Date().toLocaleDateString()}</p>
<h2>Counted from tagged moments</h2><p class="muted">These are counts of moments the coach tagged while watching, not automatically detected match statistics.</p>
<table><tr><th>Category</th><th>Moments</th>${s.halvesKnown ? "<th>1st half</th><th>2nd half</th>" : ""}</tr>
${s.byCategory.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.total}</td>${s.halvesKnown ? `<td>${c.first}</td><td>${c.second}</td>` : ""}</tr>`).join("")}
<tr><td><b>Total</b></td><td><b>${s.total}</b></td></tr></table>
${s.players.length ? `<h2>Players</h2><table><tr><th>Player</th><th>Moments</th><th>Positive</th><th>To improve</th></tr>${s.players.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.total}</td><td>${x.positive}</td><td>${x.improve}</td></tr>`).join("")}</table>` : ""}
${s.positive.length ? `<h2>Positive examples</h2><ul>${s.positive.map(moment).join("")}</ul>` : ""}
${s.improve.length ? `<h2>Areas for improvement</h2><ul>${s.improve.map(moment).join("")}</ul>` : ""}
<h2>Coach's observations</h2><div class="box">${esc(p.observations || "—")}</div>
<h2>Training priorities (set by the coach)</h2>${p.priorities.some((x) => x.trim()) ? `<ol>${p.priorities.filter((x) => x.trim()).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : "<p>—</p>"}
<h2>All tagged moments</h2><ul>${[...p.tags].sort((a, b) => a.time - b.time).map(moment).join("")}</ul>
<p class="muted">Made with QuickCut. Contains player feedback: share only with the players and parents it's meant for.</p>
<script>setTimeout(()=>print(),300)</script></body></html>`
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }))
  window.open(url, "_blank")
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function ReviewPanel({ project, onChange, onOpenTag }: Props) {
  const s = summarise(project)
  const max = Math.max(1, ...s.byCategory.map((c) => c.total))
  const fileBase = project.title.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-") || "analysis"
  return (
    <div className="space-y-4 text-xs">
      <section>
        <h3 className="text-sm font-semibold text-neutral-200">Counted from your tags</h3>
        <p className="mb-2 text-[11px] text-neutral-500">Counts of the {s.total} moment{s.total === 1 ? "" : "s"} you tagged, not automatic match statistics.{!s.halvesKnown && s.total > 0 ? " Set “Second half starts” in Analysis settings to compare halves." : ""}</p>
        {s.byCategory.length === 0 ? <p className="text-neutral-500">Nothing tagged yet.</p> : (
          <ul className="space-y-1">
            {s.byCategory.map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                <span className="w-32 shrink-0 truncate text-neutral-300">{c.name}</span>
                <span className="h-3 rounded-sm" style={{ width: `${(c.total / max) * 100}%`, minWidth: 4, background: c.color }} />
                <span className="w-6 shrink-0 tabular-nums text-neutral-200">{c.total}</span>
                {s.halvesKnown && <span className="shrink-0 tabular-nums text-[10px] text-neutral-500">{c.first} | {c.second}</span>}
              </li>
            ))}
          </ul>
        )}
        {s.halvesKnown && <p className="mt-1 text-[10px] text-neutral-500">1st half | 2nd half</p>}
      </section>

      {(s.positive.length > 0 || s.improve.length > 0) && (
        <section className="grid grid-cols-2 gap-2">
          {([["Positive examples", s.positive, "#22c55e"], ["Areas for improvement", s.improve, "#f43f5e"]] as const).map(([title, list, color]) => (
            <div key={title} className="rounded-lg border border-neutral-800 p-2">
              <p className="mb-1 font-semibold" style={{ color }}>{title} ({list.length})</p>
              <ul className="space-y-0.5">{list.slice(0, 6).map((t) => <li key={t.id}><button type="button" onClick={() => onOpenTag(t)} className="text-left text-neutral-300 hover:underline">{formatClock(t.time)}{t.players.length ? ` ${t.players.join(", ")}` : ""}{t.note ? ` – ${t.note}` : ""}</button></li>)}</ul>
            </div>
          ))}
        </section>
      )}

      {s.players.length > 0 && (
        <section>
          <h3 className="mb-1 text-sm font-semibold text-neutral-200">Players</h3>
          <table className="w-full text-left"><thead className="text-[10px] text-neutral-500"><tr><th>Player</th><th>Moments</th><th>Positive</th><th>To improve</th></tr></thead>
            <tbody>{s.players.map((x) => <tr key={x.name} className="border-t border-neutral-800 text-neutral-300"><td className="py-1">{x.name}</td><td>{x.total}</td><td>{x.positive}</td><td>{x.improve}</td></tr>)}</tbody></table>
        </section>
      )}

      <section className="space-y-2 rounded-lg border border-neutral-800 p-2.5">
        <p className="text-[11px] text-neutral-500">Your own words (shown in the report as written by the coach):</p>
        <label className="block text-neutral-300">Observations
          <textarea rows={3} value={project.observations} onChange={(e) => onChange({ observations: e.target.value })} placeholder="What went well, what didn't, patterns you noticed…"
            className="mt-1 w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1.5 text-white" />
        </label>
        <label className="block text-neutral-300">Training priorities (one per line)
          <textarea rows={3} value={project.priorities.join("\n")} onChange={(e) => onChange({ priorities: e.target.value.split("\n").map((x) => x.trimStart()).filter((x, i, a) => x || i === a.length - 1) })} placeholder={"Pressing triggers\nSecond balls"}
            className="mt-1 w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1.5 text-white" />
        </label>
      </section>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => printReport(project)} className="rounded-lg bg-neutral-200 px-3 py-1.5 font-semibold text-black">🖨 Printable report</button>
        <button type="button" onClick={() => download(`${fileBase}-moments.csv`, tagsCsv(project), "text/csv")} className="rounded-lg border border-neutral-700 px-3 py-1.5 hover:bg-neutral-800">CSV</button>
        <button type="button" onClick={() => download(`${fileBase}-report.json`, JSON.stringify(reportJson(project), null, 2), "application/json")} className="rounded-lg border border-neutral-700 px-3 py-1.5 hover:bg-neutral-800">JSON</button>
      </div>
    </div>
  )
}
