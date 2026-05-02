import { useState } from 'react'

interface LoginPageProps {
  onNavigate: (path: string) => void
}

export default function LoginPage({ onNavigate }: LoginPageProps) {
  const [mode, setMode] = useState<'select' | 'clinician'>('select')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onNavigate('/dashboard')
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Minimal nav */}
      <nav className="px-6 h-16 flex items-center">
        <button
          onClick={() => onNavigate('/')}
          className="flex items-center gap-2 text-lg font-bold text-primary tracking-tight hover:opacity-80 transition-opacity"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5" />
          </svg>
          PulmoBreath
        </button>
      </nav>

      <div className="flex-1 flex items-center justify-center px-6 pb-16">
        <div className="w-full max-w-sm">

          {mode === 'select' ? (
            /* ── Role selection ── */
            <>
              <div className="text-center mb-8">
                <h1 className="text-2xl font-bold text-gray-900">Welcome</h1>
                <p className="text-sm text-gray-500 mt-1">How would you like to continue?</p>
              </div>

              <div className="space-y-3">
                {/* Clinician */}
                <button
                  onClick={() => setMode('clinician')}
                  className="w-full bg-white rounded-2xl border border-gray-200 p-5 text-left hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 group"
                >
                  <div className="flex items-start gap-4">
                    <div className="shrink-0 w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors">
                      <svg className="w-5 h-5 text-primary group-hover:text-white transition-colors" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">I'm a clinician</p>
                      <p className="text-xs text-gray-500 mt-0.5">Upload GC-MS data, view full reports, and share results with patients</p>
                    </div>
                    <svg className="w-4 h-4 text-gray-300 shrink-0 mt-1 group-hover:text-primary transition-colors" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                  </div>
                </button>

                {/* Patient */}
                <div className="w-full bg-white rounded-2xl border border-gray-200 p-5 text-left">
                  <div className="flex items-start gap-4">
                    <div className="shrink-0 w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center">
                      <svg className="w-5 h-5 text-emerald-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">I'm a patient</p>
                      <p className="text-xs text-gray-500 mt-0.5">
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
            /* ── Clinician login ── */
            <>
              <div className="text-center mb-8">
                <button
                  onClick={() => setMode('select')}
                  className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 transition-colors mb-4"
                >
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                  </svg>
                  Back
                </button>
                <h1 className="text-2xl font-bold text-gray-900">Clinician Sign In</h1>
                <p className="text-sm text-gray-500 mt-1">Access the analysis dashboard</p>
              </div>

              <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-4">
                <div>
                  <label htmlFor="email" className="block text-xs font-medium text-gray-500 mb-1.5">Email</label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="clinician@hospital.nhs.uk"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-shadow focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-xs font-medium text-gray-500 mb-1.5">Password</label>
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-shadow focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 text-gray-500 cursor-pointer">
                    <input type="checkbox" className="rounded border-gray-300 text-primary focus:ring-primary/30" />
                    Remember me
                  </label>
                  <button type="button" className="text-primary hover:underline font-medium">
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-primary hover:bg-primary-light transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 focus:ring-offset-1"
                >
                  Sign in
                </button>
              </form>

              <p className="text-center text-xs text-gray-400 mt-6">
                Don't have an account?{' '}
                <button onClick={() => {}} className="text-primary hover:underline font-medium">
                  Request access
                </button>
              </p>

              {/* Demo hint */}
              <div className="mt-6 rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-center">
                <p className="text-xs text-blue-700">
                  <span className="font-semibold">Demo mode:</span> Click "Sign in" with any credentials to access the dashboard.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
