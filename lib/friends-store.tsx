'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { api, errorMessage, type Friend } from '@/lib/api'

type FriendsContextValue = {
  friends: Friend[]
  /** False until the first GET /api/friends has resolved. */
  loaded: boolean
  /** Message from a failed initial load; retry with reloadFriends. */
  loadError: string | null
  addFriend: (email: string) => Promise<Friend>
  removeFriend: (userId: string) => Promise<void>
  reloadFriends: () => Promise<void>
}

const FriendsContext = createContext<FriendsContextValue | null>(null)

function byName(a: Friend, b: Friend): number {
  return a.displayName.localeCompare(b.displayName)
}

export function FriendsProvider({ children }: { children: React.ReactNode }) {
  const [friends, setFriends] = useState<Friend[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const reloadFriends = useCallback(async () => {
    try {
      setFriends(await api.listFriends())
      setLoadError(null)
    } catch (err) {
      setLoadError(errorMessage(err))
      throw err
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    api
      .listFriends()
      .then((loaded) => {
        if (cancelled) return
        setFriends(loaded)
        setLoadError(null)
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  const value = useMemo<FriendsContextValue>(
    () => ({
      friends: friends ?? [],
      loaded: friends !== null,
      loadError,
      reloadFriends,
      addFriend: async (email) => {
        const friend = await api.addFriend(email)
        setFriends((prev) => [...(prev ?? []), friend].sort(byName))
        return friend
      },
      removeFriend: async (userId) => {
        await api.removeFriend(userId)
        setFriends((prev) => (prev ? prev.filter((f) => f.id !== userId) : prev))
      },
    }),
    [friends, loadError, reloadFriends],
  )

  return <FriendsContext.Provider value={value}>{children}</FriendsContext.Provider>
}

export function useFriends(): FriendsContextValue {
  const ctx = useContext(FriendsContext)
  if (!ctx) throw new Error('useFriends must be used within a FriendsProvider')
  return ctx
}
