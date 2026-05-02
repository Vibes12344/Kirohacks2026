import { useHashRoute } from './hooks/useHashRoute.ts'
import LandingPage from './pages/LandingPage.tsx'
import LoginPage from './pages/LoginPage.tsx'
import DashboardPage from './pages/DashboardPage.tsx'

export default function App() {
  const { route, navigate } = useHashRoute('/')

  switch (route) {
    case '/login':
      return <LoginPage onNavigate={navigate} />
    case '/dashboard':
      return <DashboardPage onNavigate={navigate} />
    default:
      return <LandingPage onNavigate={navigate} />
  }
}
