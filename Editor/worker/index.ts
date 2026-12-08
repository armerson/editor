// Cloudflare Worker for the Editor site. Serves the built app from ./dist and
// answers the free-music search itself, so the browser asks the same address
// as the app (no cross-site blocking) and no separate server is needed.
//
// Needs the JAMENDO_CLIENT_ID secret (Worker → Settings → Variables and Secrets).

type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> }
  JAMENDO_CLIENT_ID?: string
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } })

async function musicSearch(url: URL, env: Env): Promise<Response> {
  const clientId = env.JAMENDO_CLIENT_ID?.trim()
  if (!clientId) return json({ error: "JAMENDO_CLIENT_ID is not configured" }, 503)

  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100)
  const requested = Number(url.searchParams.get("limit") ?? 20)
  const limit = Number.isFinite(requested) && requested > 0 ? Math.min(Math.floor(requested), 50) : 20

  const params = new URLSearchParams({
    client_id: clientId,
    format: "json",
    limit: String(limit),
    audioformat: "mp32",
    order: "popularity_total",
  })
  if (q) params.set("search", q)
  else params.set("tags", "energetic")

  try {
    const upstream = await fetch(`https://api.jamendo.com/v3.0/tracks/?${params}`)
    if (!upstream.ok) throw new Error(`Jamendo returned ${upstream.status}`)
    const data = await upstream.json()
    // Short browser cache: the same search typed twice doesn't hit Jamendo again.
    return json(data, 200, { "Cache-Control": "public, max-age=300" })
  } catch (err) {
    console.error("Jamendo request failed", err)
    return json({ error: "Music search failed" }, 502)
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === "/api/music/search") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { Allow: "GET" })
      return musicSearch(url, env)
    }
    return env.ASSETS.fetch(request)
  },
}
