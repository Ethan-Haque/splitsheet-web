'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { api, eventsUrl } from '@/lib/api'
import { getClientId } from '@/lib/client-id'
import { useCurrentUser } from '@/lib/auth-store'
import { useComments } from '@/lib/comments-store'
import { useTrips } from '@/lib/trips-store'
import type { EditingState, ServerEvent, Viewer } from '@/lib/realtime-events'

/** Refreshes the server-side presence TTL (entries go stale after 60s). */
const HEARTBEAT_MS = 20_000
/** Throttle for live draft keystrokes. */
const DRAFT_THROTTLE_MS = 200
const MAX_RETRY_MS = 30_000

type RealtimeContextValue = {
  /** Latest presence snapshot per trip, self included. */
  viewersByTrip: Record<string, Viewer[]>
  enterTrip: (tripId: string) => void
  leaveTrip: (tripId: string) => void
  heartbeat: (tripId: string) => void
  /** Broadcasts what this tab is editing (throttled for draft keystrokes). */
  reportEditing: (tripId: string, editing: EditingState) => void
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null)

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { applyServerEvent, reloadTrips } = useTrips()
  const { applyCommentEvent } = useComments()
  const userId = useCurrentUser().id
  const [viewersByTrip, setViewersByTrip] = useState<Record<string, Viewer[]>>({})

  // Presence this tab is asserting, so reconnects and heartbeats can resend it.
  const viewingRef = useRef(new Set<string>())
  const editingRef = useRef(new Map<string, EditingState>())
  const draftTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  // One in-flight presence report per trip: a remount fires enter/leave/enter
  // back to back, and the server has no ordering guard, so a leave landing
  // last would delete us from presence until the next heartbeat.
  const presenceChains = useRef(new Map<string, Promise<void>>())
  // Outside the connect effect: a re-run would otherwise reset it to false and
  // permanently skip the gap-healing refetch below, which only ever runs on a
  // *re*connect.
  const everConnected = useRef(false)

  const sendPresence = useCallback((tripId: string, viewing: boolean, keepalive = false) => {
    const previous = presenceChains.current.get(tripId) ?? Promise.resolve()
    const next = previous.then(() =>
      api
        .reportPresence(
          tripId,
          {
            clientId: getClientId(),
            viewing,
            editing: viewing ? (editingRef.current.get(tripId) ?? null) : null,
          },
          { keepalive },
        )
        .catch(() => {}), // presence is best-effort; the TTL sweep self-heals
    )
    presenceChains.current.set(tripId, next)
    // Drop the chain once it drains so trips we have left stop being tracked.
    void next.then(() => {
      if (presenceChains.current.get(tripId) === next) presenceChains.current.delete(tripId)
    })
  }, [])

  useEffect(() => {
    let source: EventSource | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let retryDelay = 1000
    let disposed = false

    const connect = () => {
      if (disposed) return
      // Offline, every attempt would fail; the 'online' listener reconnects.
      if (!navigator.onLine) return
      source?.close()
      source = new EventSource(eventsUrl(), { withCredentials: true })
      source.onopen = () => {
        retryDelay = 1000
        if (everConnected.current) {
          // The stream was down and events may have been missed; one refetch
          // heals any gap (no replay). The initial load already fetched, so
          // this is skipped on the first connect.
          reloadTrips().catch(() => {})
        }
        everConnected.current = true
        // Re-assert on every connect, including the first: child effects run
        // before this one, so a trip we are already viewing reported presence
        // before the stream existed and may have missed its own snapshot.
        for (const tripId of viewingRef.current) sendPresence(tripId, true)
      }
      source.onmessage = (msg: MessageEvent<string>) => {
        let event: ServerEvent
        try {
          event = JSON.parse(msg.data) as ServerEvent
        } catch {
          return
        }
        if (event.type === 'hello') return
        if (event.type === 'presence') {
          setViewersByTrip((prev) => ({ ...prev, [event.tripId]: event.viewers }))
          return
        }
        if (event.origin === getClientId()) return // our own change, already applied
        if (event.type === 'comment:upsert' || event.type === 'comment:delete') {
          // Comments live in their own store, outside trip/money state.
          applyCommentEvent(event)
          return
        }
        applyServerEvent(event, userId)
        if (
          event.type === 'trip:delete' ||
          (event.type === 'member:delete' && event.userId === userId)
        ) {
          setViewersByTrip((prev) => {
            if (!(event.tripId in prev)) return prev
            const rest = { ...prev }
            delete rest[event.tripId]
            return rest
          })
        }
      }
      source.onerror = () => {
        // EventSource retries transient drops itself; CLOSED is fatal
        // (e.g. 401 response), so back off and rebuild the connection.
        if (source && source.readyState === EventSource.CLOSED) {
          source.close()
          retryTimer = setTimeout(connect, retryDelay)
          retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS)
        }
      }
    }
    const goOffline = () => {
      if (retryTimer) clearTimeout(retryTimer)
      retryTimer = null
      source?.close()
      source = null
    }
    const goOnline = () => {
      retryDelay = 1000
      if (retryTimer) clearTimeout(retryTimer)
      retryTimer = null
      connect()
    }
    window.addEventListener('offline', goOffline)
    window.addEventListener('online', goOnline)
    connect()
    return () => {
      disposed = true
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('online', goOnline)
      if (retryTimer) clearTimeout(retryTimer)
      source?.close()
    }
  }, [applyServerEvent, applyCommentEvent, reloadTrips, sendPresence, userId])

  // Stable callbacks: useTripPresence hangs mount/unmount effects off these,
  // so they must not be recreated when a presence snapshot arrives.
  const enterTrip = useCallback(
    (tripId: string) => {
      viewingRef.current.add(tripId)
      sendPresence(tripId, true)
    },
    [sendPresence],
  )

  const leaveTrip = useCallback(
    (tripId: string) => {
      viewingRef.current.delete(tripId)
      editingRef.current.delete(tripId)
      const timer = draftTimers.current.get(tripId)
      if (timer) {
        clearTimeout(timer)
        draftTimers.current.delete(tripId)
      }
      // keepalive lets the leave report survive the tab closing mid-flight.
      sendPresence(tripId, false, true)
    },
    [sendPresence],
  )

  const heartbeat = useCallback(
    (tripId: string) => sendPresence(tripId, true),
    [sendPresence],
  )

  const reportEditing = useCallback(
    (tripId: string, editing: EditingState) => {
      const previous = editingRef.current.get(tripId) ?? null
      editingRef.current.set(tripId, editing)
      const rowOrFieldChanged =
        editing === null ||
        previous === null ||
        previous.expenseId !== editing.expenseId ||
        previous.field !== editing.field
      if (rowOrFieldChanged) {
        const timer = draftTimers.current.get(tripId)
        if (timer) {
          clearTimeout(timer)
          draftTimers.current.delete(tripId)
        }
        sendPresence(tripId, true)
      } else if (!draftTimers.current.has(tripId)) {
        // Same field, new keystrokes: throttle so continuous typing
        // broadcasts at most every DRAFT_THROTTLE_MS.
        draftTimers.current.set(
          tripId,
          setTimeout(() => {
            draftTimers.current.delete(tripId)
            sendPresence(tripId, true)
          }, DRAFT_THROTTLE_MS),
        )
      }
    },
    [sendPresence],
  )

  const value = useMemo<RealtimeContextValue>(
    () => ({ viewersByTrip, enterTrip, leaveTrip, heartbeat, reportEditing }),
    [viewersByTrip, enterTrip, leaveTrip, heartbeat, reportEditing],
  )

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>
}

export function useRealtime(): RealtimeContextValue {
  const ctx = useContext(RealtimeContext)
  if (!ctx) throw new Error('useRealtime must be used within a RealtimeProvider')
  return ctx
}

/**
 * Other people currently viewing a trip: excludes this user entirely and
 * collapses someone's multiple tabs into one entry.
 */
export function useTripViewers(tripId: string): Viewer[] {
  const { viewersByTrip } = useRealtime()
  const userId = useCurrentUser().id
  return useMemo(() => {
    const seen = new Set<string>()
    return (viewersByTrip[tripId] ?? []).filter((v) => {
      if (v.userId === userId || seen.has(v.userId)) return false
      seen.add(v.userId)
      return true
    })
  }, [viewersByTrip, tripId, userId])
}

/** Reports this tab as viewing `tripId` while the caller is mounted. */
export function useTripPresence(tripId: string): void {
  const { enterTrip, leaveTrip, heartbeat } = useRealtime()
  useEffect(() => {
    enterTrip(tripId)
    const timer = setInterval(() => heartbeat(tripId), HEARTBEAT_MS)
    return () => {
      clearInterval(timer)
      leaveTrip(tripId)
    }
  }, [tripId, enterTrip, leaveTrip, heartbeat])
}

/** Remote editors keyed by expense id (including 'new'), excluding this user. */
export function useEditingByExpense(tripId: string): Map<string, Viewer[]> {
  const { viewersByTrip } = useRealtime()
  const userId = useCurrentUser().id
  return useMemo(() => {
    const editors = new Map<string, Viewer[]>()
    for (const viewer of viewersByTrip[tripId] ?? []) {
      if (viewer.userId === userId || !viewer.editing) continue
      const list = editors.get(viewer.editing.expenseId) ?? []
      list.push(viewer)
      editors.set(viewer.editing.expenseId, list)
    }
    return editors
  }, [viewersByTrip, tripId, userId])
}
