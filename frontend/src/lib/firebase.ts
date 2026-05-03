/**
 * Firebase initialisation — single source of truth for `db` and `auth`.
 *
 * All config values are read from Vite environment variables so that no
 * credentials are ever hardcoded.  Copy `.env.example` to `.env.local`
 * and fill in your project values before running the dev server.
 */

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app'
import {
  getFirestore,
  type Firestore,
} from 'firebase/firestore'
import {
  getAuth,
  type Auth,
} from 'firebase/auth'

const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY            as string,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN        as string,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID         as string,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET     as string,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID             as string,
}

// Guard against double-initialisation in HMR / test environments
const app: FirebaseApp =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0]!

export const db: Firestore = getFirestore(app)
export const auth: Auth    = getAuth(app)
export default app
