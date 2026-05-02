import { useMemo } from 'react'
import { useHashRoute } from './hooks/useHashRoute.ts'
import LandingPage from './pages/LandingPage.tsx'
import LoginPage from './pages/LoginPage.tsx'
import DashboardPage from './pages/DashboardPage.tsx'
import PatientReportPage from './pages/PatientReportPage.tsx'
import type { ClinicalReport } from './types.ts'

function decodeReport(encoded: string): ClinicalReport | null {
  try {
    // Restore standard base64 from URL-safe variant
    let b64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
    // Re-add padding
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

export default function App() {
  const { route, navigate } = useHashRoute('/')

  // Check for patient report route: /report/<base64-encoded-report>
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
    case '/dashboard':
      return <DashboardPage onNavigate={navigate} />
    default:
      return <LandingPage onNavigate={navigate} />
  }
}
