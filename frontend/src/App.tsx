import { useMemo, useCallback, Component, lazy, Suspense, type ReactNode } from 'react'
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useParams,
} from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.tsx'
import ProtectedRoute from './components/ProtectedRoute.tsx'
import type { ClinicalReport } from './types.ts'

/* ── Lazy-loaded pages (code-split) ── */
const LandingPage = lazy(() => import('./pages/LandingPage.tsx'))
const LoginPage = lazy(() => import('./pages/LoginPage.tsx'))
const SignupPage = lazy(() => import('./pages/SignupPage.tsx'))
const DashboardPage = lazy(() => import('./pages/DashboardPage.tsx'))
const PatientReportPage = lazy(() => import('./pages/PatientReportPage.tsx'))

/* ── Minimal loading fallback ── */
function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="flex items-center gap-3 text-gray-400">
        <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        <span className="text-sm font-medium">Loading…</span>
      </div>
    </div>
  )
}

/* ── Error Boundary ── */
interface ErrorBoundaryState {
  hasError: boolean
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-6">
          <div className="text-center max-w-sm">
            <div className="mx-auto w-14 h-14 rounded-full bg-red-100 flex items-center justify-center mb-4">
              <svg className="w-7 h-7 text-red-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
              </svg>
            </div>
            <h1 className="text-lg font-bold text-gray-900 mb-2">Something went wrong</h1>
            <p className="text-sm text-gray-500 mb-6">An unexpected error occurred. Please reload the page.</p>
            <button
              onClick={() => { this.setState({ hasError: false }); window.location.href = '/' }}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors"
            >
              Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

/* ── Report decoder ── */
function decodeReport(encoded: string): ClinicalReport | null {
  try {
    if (encoded.length > 700_000) return null

    let b64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
    while (b64.length % 4 !== 0) b64 += '='
    const binary = atob(b64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    const json = new TextDecoder().decode(bytes)
    const parsed = JSON.parse(json)

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof parsed.report_id !== 'string' ||
      typeof parsed.sample_id !== 'string' ||
      typeof parsed.gp_flag !== 'object' ||
      typeof parsed.gp_flag?.text !== 'string' ||
      typeof parsed.gp_flag?.threshold_met !== 'boolean' ||
      typeof parsed.pulmonologist_report !== 'object' ||
      typeof parsed.pulmonologist_report?.risk_score !== 'number'
    ) {
      return null
    }

    return parsed as ClinicalReport
  } catch {
    return null
  }
}

/* ── Route wrapper for /report/:encoded ── */
function ReportRoute() {
  const { encoded } = useParams<{ encoded: string }>()
  const navigate = useNavigate()
  const onNavigate = useCallback((path: string) => navigate(path), [navigate])

  const report = useMemo(() => {
    if (!encoded) return null
    return decodeReport(encoded)
  }, [encoded])

  if (!report) return <Navigate to="/" replace />

  return <PatientReportPage report={report} onNavigate={onNavigate} />
}

/* ── Page wrappers that bridge onNavigate → useNavigate ── */
function LandingRoute() {
  const navigate = useNavigate()
  const onNavigate = useCallback((path: string) => navigate(path), [navigate])
  return <LandingPage onNavigate={onNavigate} />
}

function LoginRoute() {
  const navigate = useNavigate()
  const onNavigate = useCallback((path: string) => navigate(path), [navigate])
  return <LoginPage onNavigate={onNavigate} />
}

function SignupRoute() {
  const navigate = useNavigate()
  const onNavigate = useCallback((path: string) => navigate(path), [navigate])
  return <SignupPage onNavigate={onNavigate} />
}

function DashboardRoute() {
  const navigate = useNavigate()
  const onNavigate = useCallback((path: string) => navigate(path), [navigate])
  return (
    <ProtectedRoute onNavigate={onNavigate}>
      <DashboardPage onNavigate={onNavigate} />
    </ProtectedRoute>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<LandingRoute />} />
              <Route path="/login" element={<LoginRoute />} />
              <Route path="/signup" element={<SignupRoute />} />
              <Route path="/dashboard" element={<DashboardRoute />} />
              <Route path="/report/:encoded" element={<ReportRoute />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
