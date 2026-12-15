'use client'

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { api, ApiError, type AuthUser } from '@/lib/api'
import { cacheUser, cachedUser, clearOfflineData, forgetUser } from '@/lib/offline-store'

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn'

type AuthState = { status: AuthStatus; user: AuthUser | null }

type AuthContextValue = AuthState & {
  login: (email: string, password: string) => Promise<void>
  /**
   * Creates the account and emails a verify link; resolves to the address it
   * went to. Doesn't sign in — the link does that.
   */
  register: (
    email: string,
    password: string,
    displayName: string,
    next?: string,
  ) => Promise<string>
  /** Adopts a session the server already started (verify and reset links). */
  signInWith: (user: AuthUser) => void
  logout: () => Promise<void>
  /** Saves how trip-mates should pay you; blank clears it. */
  updatePayInfo: (payInfo: string | null) => Promise<AuthUser>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null })

  useEffect(() => {
    let cancelled = false
    api
      .me()
      .then((user) => {
        cacheUser(user)
        if (!cancelled) setState({ status: 'signedIn', user })
      })
      .catch((err) => {
        if (cancelled) return
        // No connection isn't a sign-out: open as whoever was last signed in
        // here, from what's cached. A real 401 forgets them.
        const offline = err instanceof ApiError && err.status === 0
        const user = offline ? cachedUser() : null
        if (user) {
          setState({ status: 'signedIn', user })
          return
        }
        if (err instanceof ApiError && err.status === 401) forgetUser()
        setState({ status: 'signedOut', user: null })
      })
    return () => {
      cancelled = true
    }
  }, [])

  // The api client fires this on any 401, e.g. when the session expires.
  useEffect(() => {
    const onUnauthorized = () =>
      setState((s) => {
        if (s.status !== 'signedIn') return s
        forgetUser()
        return { status: 'signedOut', user: null }
      })
    window.addEventListener('api:unauthorized', onUnauthorized)
    return () => window.removeEventListener('api:unauthorized', onUnauthorized)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      login: async (email, password) => {
        const user = await api.login({ email, password })
        cacheUser(user)
        setState({ status: 'signedIn', user })
      },
      register: async (email, password, displayName, next) => {
        const res = await api.register({ email, password, displayName, next })
        return res.email
      },
      signInWith: (user) => {
        cacheUser(user)
        setState({ status: 'signedIn', user })
      },
      logout: async () => {
        await api.logout()
        // The next person on this device must not see this account's trips.
        await clearOfflineData()
        setState({ status: 'signedOut', user: null })
      },
      updatePayInfo: async (payInfo) => {
        const user = await api.updateMe({ payInfo })
        cacheUser(user)
        setState({ status: 'signedIn', user })
        return user
      },
    }),
    [state],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}

/** The signed-in user, for components rendered only behind the auth gate. */
export function useCurrentUser(): AuthUser {
  const { user } = useAuth()
  if (!user) throw new Error('useCurrentUser called while signed out')
  return user
}
