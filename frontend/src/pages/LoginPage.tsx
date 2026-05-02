import { useState } from 'react'

interface LoginPageProps {
  onNavigate: (path: string) => void
}

export default function LoginPage({ onNavigate }: LoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    // Mock login — just navigate to dashboard
    onNavigate('/dashboard')
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Minimal nav */}
      <nav className="px-6 h-16 flex items-center">
        <button
          onClick={() => onNavigate('/')}
          className="text-lg font-bold text-primary tracking-tight hover:opacity-80 transition-opacity"
        >
          PulmoBreath
        </button>
      </nav>

      {/* Login card */}
      <div className="flex-1 flex items-center justify-center px-6 pb-16">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-gray-900">Welcome back</h1>
            <p className="text-sm text-gray-500 mt-1">Sign in to access the analysis dashboard</p>
          </div>

          <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-gray-500 mb-1.5">
                Email
              </label>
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
              <label htmlFor="password" className="block text-xs font-medium text-gray-500 mb-1.5">
                Password
              </label>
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
            <button onClick={() => onNavigate('/login')} className="text-primary hover:underline font-medium">
              Request access
            </button>
          </p>

          {/* Demo hint */}
          <div className="mt-6 rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-center">
            <p className="text-xs text-blue-700">
              <span className="font-semibold">Demo mode:</span> Click "Sign in" with any credentials to access the dashboard.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
