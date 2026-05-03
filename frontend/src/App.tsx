import { useMemo } from 'react'
import { useHashRoute } from './hooks/useHashRoute.ts'
import { AuthProvider } from './context/AuthContext.tsx'
import ProtectedRoute from './components/ProtectedRoute.tsx'
import LandingPage from './pages/LandingPage.tsx'
import LoginPage from './pages/LoginPage.tsx'
import SignupPage from './pages/SignupPage.tsx'
import DashboardPage from './pages/DashboardPage.tsx'
import PatientReportPage from './pages/PatientReportPage.tsx'
import type { ClinicalReport } from './types.ts'

function decodeReport(encoded: string): ClinicalReport | null {
  try {
    let b64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
    while (b64.length % 4 !== 0) b64 += '='
    const binary = atob(b64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    const json = new TextDecoder().decode(bytes)
    return JSON.parse(json) as ClinicalReport
  } catch {
    return null
  }
}

function Routes() {
  const { route, navigate } = useHashRoute('/')

  const patientReport = useMemo(() => {
    if (!route.startsWith('/report/')) return null
    const encoded = route.slice('/report/'.length)
    if (!encoded) return null
    return decodeReport(encoded)
  }, [route])

  if (patientReport) {
    return <PatientReportPage report={patientReport} onNavigate={navigate} />
  }

  switch (route) {
    case '/login':
      return <LoginPage onNavigate={navigate} />
    case '/signup':
      return <SignupPage onNavigate={navigate} />
    case '/dashboard':
      return (
        <ProtectedRoute onNavigate={navigate}>
          <DashboardPage onNavigate={navigate} />
        </ProtectedRoute>
      )
    default:
      return <LandingPage onNavigate={navigate} />
  }
}

export default function App() {
  return (
    <AuthProvider>
      <Routes />
    </AuthProvider>
  )
}
