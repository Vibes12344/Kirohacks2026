/**
 * LoginPage — Firebase email/password sign-in.
 * Clinical Blue palette (slate-50 / blue-900).
 * Disclaimer: "Authorized Personnel Only — Research Use Only Prototype."
 */

import { useState } from 'react'
import { useAuth } from '../context/AuthContext.tsx'

interface LoginPageProps {
  onNavigate: (path: string) => void
}

/* ── Shared disclaimer banner ── */
function RuoBanner() {
  return (
    <div className="rounded-lg bg-blue-950/10 border border-blue-900/20 px-4 py-3 text-center">
      <p className="text-xs font-semibold text-blue-900 uppercase tracking-wider">
        Authorized Personnel Only
      </p>
      <p className="text-xs text-blue-800/70 mt-0.5">
        Research Use Only Prototype — Not for clinical decision-making
      </p>
    </div>
  )
}

export default function LoginPage({ onNavigate }: LoginPageProps) {
  const { signIn } = useAuth()
  const [mode, setMode] = useState<'select' | 'clinician'>('select')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await signIn(email, password)
      onNavigate('/dashboard')
    } catch (err: unknown) {
      const code = (err as { code?: string }).code ?? ''
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setError('Invalid email or password. Please try again.')
      } else if (code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Please wait a moment and try again.')
      } else {
        setError('Sign-in failed. Please check your connection and try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Nav */}
      <nav className="px-6 h-16 flex items-center border-b border-slate-200 bg-white">
        <button
          onClick={() => onNavigate('/')}
          className="flex items-center gap-2 text-lg font-bold text-blue-900 tracking-tight hover:opacity-80 transition-opacity"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5" />
          </svg>
          PulmoBreath
        </button>
      </nav>

      <div className="flex-1 flex items-center justify-center px-6 pb-16">
        <div className="w-full max-w-sm space-y-5">

          {mode === 'select' ? (
            <>
              <div className="text-center">
                <h1 className="text-2xl font-bold text-blue-900">Welcome</h1>
                <p className="text-sm text-slate-500 mt-1">How would you like to continue?</p>
              </div>

              <RuoBanner />

              <div className="space-y-3">
                {/* Clinician */}
                <button
                  onClick={() => setMode('clinician')}
                  className="w-full bg-white rounded-2xl border border-slate-200 p-5 text-left hover:border-blue-400/60 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 group"
                >
                  <div className="flex items-start gap-4">
                    <div className="shrink-0 w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center group-hover:bg-blue-900 transition-colors">
                      <svg className="w-5 h-5 text-blue-900 group-hover:text-white transition-colors" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5" />
                      </svg>
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-blue-900">I'm a clinician</p>
                      <p className="text-xs text-slate-500 mt-0.5">Upload GC-MS data, view full reports, and share results with patients</p>
                    </div>
                    <svg className="w-4 h-4 text-slate-300 shrink-0 mt-1 group-hover:text-blue-900 transition-colors" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                  </div>
                </button>

                {/* Patient */}
                <div className="w-full bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-start gap-4">
                    <div className="shrink-0 w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center">
                      <svg className="w-5 h-5 text-emerald-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-blue-900">I'm a patient</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Your doctor will share a link with your results. Open that link directly — no login needed.
                      </p>
                      <div className="mt-3 rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
                        <p className="text-xs text-blue-700">
                          <span className="font-semibold">Tip:</span> Check your email or messages from your doctor for a link starting with <span className="font-mono">pulmobreath...#/report/</span>
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="text-center">
                <button
                  onClick={() => { setMode('select'); setError(null) }}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 transition-colors mb-4"
                >
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                  </svg>
                  Back
                </button>
                <h1 className="text-2xl font-bold text-blue-900">Clinician Sign In</h1>
                <p className="text-sm text-slate-500 mt-1">Access the analysis dashboard</p>
              </div>

              <RuoBanner />

              <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-4">
                <div>
                  <label htmlFor="email" className="block text-xs font-medium text-slate-500 mb-1.5">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="clinician@hospital.nhs.uk"
                    required
                    autoComplete="email"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-blue-900 placeholder:text-slate-400 transition-shadow focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-xs font-medium text-slate-500 mb-1.5">
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    autoComplete="current-password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-blue-900 placeholder:text-slate-400 transition-shadow focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>

                {error && (
                  <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-800" role="alert">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-900/30 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <span className="inline-flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Signing in…
                    </span>
                  ) : 'Sign in'}
                </button>
              </form>

              <p className="text-center text-xs text-slate-400">
                Don't have an account?{' '}
                <button
                  onClick={() => onNavigate('/signup')}
                  className="text-blue-900 hover:underline font-medium"
                >
                  Request access
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
