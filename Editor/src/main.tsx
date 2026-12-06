import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Shell } from './Shell.tsx'
import { BetaGate } from './components/BetaGate.tsx'

// A tab opened before an update asks for the old version's files (each
// deploy renames them), so loading part of the app, such as the video maker,
// fails. Reload once to pick up the new version: the reel comes back by itself.
// At most once a minute, so a real network problem can't cause a reload loop.
window.addEventListener('vite:preloadError', (event) => {
  const key = 'quickcut-reloaded-for-update'
  let last = 0
  try { last = Number(sessionStorage.getItem(key) || 0) } catch { /* private mode */ }
  if (Date.now() - last < 60_000) return
  try { sessionStorage.setItem(key, String(Date.now())) } catch { /* private mode */ }
  event.preventDefault()
  window.location.reload()
})

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BetaGate>
      <Shell />
    </BetaGate>
  </StrictMode>,
)
