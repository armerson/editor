export type MusicTrack = {
  id: string
  name: string
  artist_name: string
  duration: number
  audio: string
  image: string
}

/**
 * Search the free music library (Jamendo) through this site's own
 * /api/music/search, answered by the Cloudflare Worker (worker/index.ts).
 * Throws "not_configured" if the Worker has no Jamendo client ID.
 */
export async function searchMusic(query: string, limit = 20): Promise<MusicTrack[]> {
  const params = new URLSearchParams({ limit: String(limit) })
  if (query.trim()) params.set("q", query.trim())
  const res = await fetch(`/api/music/search?${params}`)
  if (res.status === 503) throw new Error("not_configured")
  // Hosts without the Worker (e.g. `npm run dev`) answer with the app's page.
  if (!(res.headers.get("Content-Type") ?? "").includes("application/json")) throw new Error("unavailable")
  if (!res.ok) throw new Error(`Music search failed: ${res.status}`)
  const data = await res.json() as { results?: MusicTrack[] }
  return data.results ?? []
}
