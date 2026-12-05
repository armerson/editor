import { type ReactNode, useState, useEffect } from "react"
import { AuthProvider } from "../context/AuthContext"

const API_BASE = ((import.meta.env.VITE_RENDER_API_BASE as string | undefined) ?? "http://localhost:3001").replace(/\/$/, "")

const JWT_KEY = "auth_jwt"
const BYPASS_KEY = "beta_token"

type Mode = "signin" | "register"
type Props = { children: ReactNode }

// QuickCut opens straight away: no account is needed to edit or to make a
// video on this device. Signing in is only for things that use our server
// (rendering on the server, music search); those ask via requestSignIn().
export function BetaGate({ children }: Props) {
  const [signedIn, setSignedIn] = useState(() => hasSession())
  const [dialogOpen, setDialogOpen] = useState(false)

  useEffect(() => {
    // ?bypass=<token> — remember the tester token and clean the URL
    const params = new URLSearchParams(window.location.search)
    const bypass = params.get("bypass")
    if (bypass) {
      localStorage.setItem(BYPASS_KEY, bypass)
      params.delete("bypass")
      const clean = window.location.pathname + (params.size ? "?" + params.toString() : "")
      window.history.replaceState({}, "", clean)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the URL once on load
      setSignedIn(true)
    }
  }, [])

  return (
    <AuthProvider signedIn={signedIn} onLogout={() => setSignedIn(false)} onRequestSignIn={() => setDialogOpen(true)}>
      {children}
      {dialogOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 px-4" onClick={() => setDialogOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm">
            <SignInForm onSignedIn={() => { setSignedIn(true); setDialogOpen(false) }} onCancel={() => setDialogOpen(false)} />
          </div>
        </div>
      )}
    </AuthProvider>
  )
}

function hasSession(): boolean {
  try { return !!(localStorage.getItem(JWT_KEY) || localStorage.getItem(BYPASS_KEY)) } catch { return false }
}

/** Email + password sign-in / register, shown in a dialog when a server feature needs it. */
function SignInForm({ onSignedIn, onCancel }: { onSignedIn: () => void; onCancel: () => void }) {
  const [mode, setMode] = useState<Mode>("signin")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setPassword("")
    setConfirmPassword("")
  }

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      })
      const data = await res.json().catch(() => ({})) as { token?: string; error?: string }
      if (!res.ok || !data.token) {
        setError(data.error ?? "Login failed. Check your credentials.")
        return
      }
      localStorage.setItem(JWT_KEY, data.token)
      onSignedIn()
    } catch {
      setError("Could not reach server. Is the backend running?")
    } finally {
      setLoading(false)
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    if (password !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.")
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      })
      const data = await res.json().catch(() => ({})) as { token?: string; error?: string }
      if (!res.ok || !data.token) {
        setError(data.error ?? "Registration failed. Please try again.")
        return
      }
      localStorage.setItem(JWT_KEY, data.token)
      onSignedIn()
    } catch {
      setError("Could not reach server. Is the backend running?")
    } finally {
      setLoading(false)
    }
  }

  const isSignIn = mode === "signin"

  return (
    <div>
      <div className="relative w-full max-w-sm rounded-2xl border border-neutral-800 bg-neutral-900 p-8 shadow-2xl">
        <button type="button" onClick={onCancel} aria-label="Close" className="absolute right-3 top-2 text-xl text-neutral-500 hover:text-white">×</button>
        {/* Logo / title */}
        <div className="mb-6 text-center">
          <span className="text-3xl">⚽</span>
          <h1 className="mt-2 text-xl font-bold text-white">QuickCut</h1>
          <p className="mt-1 text-sm text-neutral-400">{isSignIn ? "Sign in to make videos on our server and search music" : "Create your account"}</p>
        </div>

        {/* Mode toggle */}
        <div className="mb-6 flex rounded-lg border border-neutral-700 p-1">
          <button
            type="button"
            onClick={() => switchMode("signin")}
            className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-colors ${
              isSignIn
                ? "bg-neutral-700 text-white"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => switchMode("register")}
            className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-colors ${
              !isSignIn
                ? "bg-neutral-700 text-white"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={isSignIn ? handleSignIn : handleRegister} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(null) }}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-neutral-700 px-4 py-2.5 text-sm bg-neutral-800 text-white placeholder-neutral-500 outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete={isSignIn ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(null) }}
              placeholder="••••••••"
              className="w-full rounded-lg border border-neutral-700 px-4 py-2.5 text-sm bg-neutral-800 text-white placeholder-neutral-500 outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
            />
          </div>

          {!isSignIn && (
            <div>
              <label htmlFor="login-confirm" className="mb-1.5 block text-xs font-medium text-neutral-300">
                Confirm password
              </label>
              <input
                id="login-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => { setConfirmPassword(e.target.value); setError(null) }}
                placeholder="••••••••"
                className={`w-full rounded-lg border px-4 py-2.5 text-sm bg-neutral-800 text-white placeholder-neutral-500 outline-none focus:ring-2 ${
                  error
                    ? "border-red-500 focus:ring-red-500/40"
                    : "border-neutral-700 focus:ring-amber-500/40 focus:border-amber-500"
                }`}
              />
            </div>
          )}

          {error && (
            <p className="text-xs text-red-400">{error}</p>
          )}

          <button
            type="submit"
            disabled={!email || !password || (!isSignIn && !confirmPassword) || loading}
            className="w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {loading
              ? isSignIn ? "Signing in…" : "Creating account…"
              : isSignIn ? "Sign in" : "Create account"}
          </button>
        </form>
      </div>
    </div>
  )
}
