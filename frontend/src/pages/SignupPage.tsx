/**
 * SignupPage — Firebase email/password account creation.
 * Clinical Blue palette (slate-50 / blue-900).
 * Disclaimer: "Authorized Personnel Only — Research Use Only Prototype."
 */

import { useState } from 'react'
import { useAuth } from '../context/AuthContext.tsx'

interface SignupPageProps {
  onNavigate: (path: string) => void
}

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

export default function SignupPage({ onNavigate }: SignupPageProps) {
  const { signUp } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    setLoading(true)
    try {
      await signUp(email, password)
      onNavigate('/dashboard')
    } catch (err: unknown) {
      const code = (err as { code?: string }).code ?? ''
      if (code === 'auth/email-already-in-use') {
        setError('An account with this email already exists.')
      } else if (code === 'auth/invalid-email') {
        setError('Please enter a valid email address.')
      } else if (code === 'auth/weak-password') {
        setError('Password is too weak. Use at least 8 characters.')
      } else {
        setError('Account creation failed. Please try again.')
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
          className="flex items-center gap-1 text-lg font-bold text-blue-900 tracking-tight hover:opacity-80 transition-opacity"
        >
          <img src="/ChatGPT_Image_May_2__2026__07_14_08_PM-removebg-preview.png" alt="PulmoBreath logo" className="h-14 w-14 object-contain -my-2 translate-y-0.5" />
          PulmoBreath
        </button>
      </nav>

      <div className="flex-1 flex items-center justify-center px-6 pb-16">
        <div className="w-full max-w-sm space-y-5">

          <div className="text-center">
            <h1 className="text-2xl font-bold text-blue-900">Create Account</h1>
            <p className="text-sm text-slate-500 mt-1">Register for research access</p>
          </div>

          <RuoBanner />

          <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-4">
            <div>
              <label htmlFor="su-email" className="block text-xs font-medium text-slate-500 mb-1.5">
                Institutional Email
              </label>
              <input
                id="su-email"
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
              <label htmlFor="su-password" className="block text-xs font-medium text-slate-500 mb-1.5">
                Password <span className="text-slate-400 font-normal">(min. 8 characters)</span>
              </label>
              <input
                id="su-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="new-password"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-blue-900 placeholder:text-slate-400 transition-shadow focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
            </div>

            <div>
              <label htmlFor="su-confirm" className="block text-xs font-medium text-slate-500 mb-1.5">
                Confirm Password
              </label>
              <input
                id="su-confirm"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="new-password"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-blue-900 placeholder:text-slate-400 transition-shadow focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
            </div>

            {/* RUO acknowledgement checkbox */}
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                required
                className="mt-0.5 rounded border-slate-300 text-blue-900 focus:ring-blue-900/30"
              />
              <span className="text-xs text-slate-600 leading-relaxed">
                I confirm this is an institutional account and I understand this tool is a{' '}
                <span className="font-semibold text-blue-900">Research Use Only prototype</span>{' '}
                not approved for clinical decision-making.
              </span>
            </label>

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
                  Creating account…
                </span>
              ) : 'Create account'}
            </button>
          </form>

          <p className="text-center text-xs text-slate-400">
            Already have an account?{' '}
            <button
              onClick={() => onNavigate('/login')}
              className="text-blue-900 hover:underline font-medium"
            >
              Sign in
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}
