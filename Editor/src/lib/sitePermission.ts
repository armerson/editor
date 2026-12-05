// Sites allowed to send data to QuickCut with window.postMessage. The coach
// is asked once per site; the answer is remembered on this device. Shared
// with the Analysis workspace's list ("origin|access").
const KEY = "quickcut-allowed-origins"

const allowed = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") } catch { return [] } }

/** True if `origin` may do `access` (asking the coach the first time). */
export function askSitePermission(origin: string, access: "add" | "read", what: string): boolean {
  const grant = `${origin}|${access}`
  if (allowed().includes(grant)) return true
  if (!window.confirm(`${origin} wants to ${what}. Allow this site? (You can only undo this by clearing site data.)`)) return false
  try { localStorage.setItem(KEY, JSON.stringify([...allowed(), grant])) } catch { /* private mode */ }
  return true
}
