/**
 * ProtectedRoute — wraps any page that requires authentication.
 *
 * If the user is not signed in, renders null and navigates to /login.
 * If the user is signed in, renders children normally.
 */

import { useEffect } from 'react'
import { useAuth } from '../context/AuthContext.tsx'

interface ProtectedRouteProps {
  children: React.ReactNode
  onNavigate: (path: string) => void
}

export default function ProtectedRoute({ children, onNavigate }: ProtectedRouteProps) {
  const { currentUser } = useAuth()

  useEffect(() => {
    if (!currentUser) {
      onNavigate('/login')
    }
  }, [currentUser, onNavigate])

  if (!currentUser) return null

  return <>{children}</>
}
