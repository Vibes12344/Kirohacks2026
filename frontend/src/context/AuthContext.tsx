/**
 * AuthContext — Firebase Authentication state for the entire app.
 *
 * Provides:
 *   currentUser  — the Firebase User object (null when signed out)
 *   loading      — true while onAuthStateChanged is resolving on first load
 *   signUp()     — create a new account with email + password
 *   signIn()     — sign in with email + password
 *   logout()     — sign out and clear session
 *
 * onAuthStateChanged persists the session across page refreshes automatically
 * because Firebase stores the token in IndexedDB by default.
 */

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type User,
  type UserCredential,
} from 'firebase/auth'
import { auth } from '../lib/firebase.ts'

// ---------------------------------------------------------------------------
// Context shape
// ---------------------------------------------------------------------------

interface AuthContextValue {
  /** The currently authenticated Firebase user, or null if signed out. */
  currentUser: User | null
  /** True while the initial auth state is being resolved from storage. */
  loading: boolean
  /** Create a new account. Throws on failure (e.g. email already in use). */
  signUp: (email: string, password: string) => Promise<UserCredential>
  /** Sign in with existing credentials. Throws on failure. */
  signIn: (email: string, password: string) => Promise<UserCredential>
  /** Sign out the current user. */
  logout: () => Promise<void>
}

// ---------------------------------------------------------------------------
// Context + hook
// ---------------------------------------------------------------------------

const AuthContext = createContext<AuthContextValue | null>(null)

/**
 * useAuth — consume the AuthContext.
 * Must be called inside an <AuthProvider>.
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>')
  }
  return ctx
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Persist session across refreshes — onAuthStateChanged fires once on mount
  // with the stored credential (or null), then on every subsequent auth change.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user)
      setLoading(false)
    })
    return unsubscribe  // cleanup listener on unmount
  }, [])

  const signUp = (email: string, password: string) =>
    createUserWithEmailAndPassword(auth, email, password)

  const signIn = (email: string, password: string) =>
    signInWithEmailAndPassword(auth, email, password)

  const logout = () => signOut(auth)

  const value: AuthContextValue = {
    currentUser,
    loading,
    signUp,
    signIn,
    logout,
  }

  // Don't render children until the initial auth state is known —
  // prevents a flash of the login page for already-authenticated users.
  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  )
}
