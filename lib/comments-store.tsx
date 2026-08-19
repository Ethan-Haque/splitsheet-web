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
import { api } from '@/lib/api'
import { useErrorToast } from '@/components/ui/toast'
import type { Comment } from '@/lib/expense-data'
import type { ServerEvent } from '@/lib/realtime-events'

/**
 * Per-expense comment threads, kept out of the trip's money model entirely.
 * Counts are seeded once per trip (for the ledger badges) and a thread's full
 * body list is fetched lazily the first time it is opened. Realtime
 * `comment:*` events fold in here, forwarded by the realtime store.
 */

type CommentEvent = Extract<ServerEvent, { type: 'comment:upsert' | 'comment:delete' }>

/** Cap on the realtime-event dedupe window; see `appliedEvents` below. */
const MAX_APPLIED_EVENTS = 500

/**
 * Trims the dedupe window back to its cap. A redelivery arrives within seconds
 * of the original, so only a recent window is worth remembering. Insertion
 * order is arrival order, which makes the oldest key the first one Set
 * iteration yields.
 */
function forgetOldestApplied(seen: Set<string>): void {
  while (seen.size > MAX_APPLIED_EVENTS) {
    const oldest = seen.values().next()
    if (oldest.done) break
    seen.delete(oldest.value)
  }
}

type CommentsContextValue = {
  /** Comment counts by expense id (across whichever trips have been opened). */
  counts: Record<string, number>
  /** Loaded threads by expense id; undefined until first fetched. */
  threads: Record<string, Comment[] | undefined>
  ensureCounts: (tripId: string) => void
  ensureThread: (tripId: string, expenseId: string) => void
  add: (tripId: string, expenseId: string, body: string) => Promise<void>
  remove: (tripId: string, expenseId: string, commentId: string) => Promise<void>
  /** Applies a realtime comment event from another client. Idempotent: a
      redelivered event is dropped rather than counted twice. */
  applyCommentEvent: (event: CommentEvent) => void
}

const CommentsContext = createContext<CommentsContextValue | null>(null)

function sortByCreated(list: Comment[]): Comment[] {
  return [...list].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))
}

export function CommentsProvider({ children }: { children: React.ReactNode }) {
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [threads, setThreads] = useState<Record<string, Comment[] | undefined>>({})
  const toastError = useErrorToast()

  // Guards so a re-render or a second opener never double-fetches.
  const countTrips = useRef(new Set<string>())
  const threadExpenses = useRef(new Set<string>())

  // Realtime events the badge counts have already absorbed, keyed by kind and
  // comment id. The stream can redeliver, and a count is the one piece of state
  // here that a replay would corrupt silently: the thread list dedupes by id on
  // its own, but `counts` is a running total with nothing to check against.
  // Comments are only ever created or deleted, never edited, so the id settles
  // an event completely.
  const appliedEvents = useRef(new Set<string>())

  const bumpCount = useCallback((expenseId: string, delta: number) => {
    setCounts((prev) => ({ ...prev, [expenseId]: Math.max(0, (prev[expenseId] ?? 0) + delta) }))
  }, [])

  const ensureCounts = useCallback((tripId: string) => {
    if (countTrips.current.has(tripId)) return
    countTrips.current.add(tripId)
    api
      .listCommentCounts(tripId)
      .then(({ counts: fresh }) => setCounts((prev) => ({ ...prev, ...fresh })))
      .catch(() => countTrips.current.delete(tripId)) // let a later mount retry
  }, [])

  const ensureThread = useCallback((tripId: string, expenseId: string) => {
    if (threadExpenses.current.has(expenseId)) return
    threadExpenses.current.add(expenseId)
    api
      .listComments(tripId, expenseId)
      .then((list) => {
        const sorted = sortByCreated(list)
        setThreads((prev) => ({ ...prev, [expenseId]: sorted }))
        // The fetched thread is authoritative for its own count.
        setCounts((prev) => ({ ...prev, [expenseId]: sorted.length }))
      })
      .catch((err) => {
        threadExpenses.current.delete(expenseId)
        toastError(err)
      })
  }, [toastError])

  const add = useCallback(async (tripId: string, expenseId: string, body: string) => {
    const created = await api.addComment(tripId, expenseId, body)
    setThreads((prev) => {
      const current = prev[expenseId]
      if (!current) return prev // thread not open; the count bump alone suffices
      return { ...prev, [expenseId]: sortByCreated([...current, created]) }
    })
    bumpCount(expenseId, 1)
  }, [bumpCount])

  const remove = useCallback(
    async (tripId: string, expenseId: string, commentId: string) => {
      // Optimistic: drop it now, restore if the delete fails.
      let removed: Comment | undefined
      setThreads((prev) => {
        const current = prev[expenseId]
        if (!current) return prev
        removed = current.find((c) => c.id === commentId)
        return { ...prev, [expenseId]: current.filter((c) => c.id !== commentId) }
      })
      bumpCount(expenseId, -1)
      try {
        await api.deleteComment(tripId, commentId)
      } catch (err) {
        if (removed) {
          const restored = removed
          setThreads((prev) => {
            const current = prev[expenseId]
            if (!current) return prev
            return { ...prev, [expenseId]: sortByCreated([...current, restored]) }
          })
        }
        bumpCount(expenseId, 1)
        toastError(err)
      }
    },
    [bumpCount, toastError],
  )

  const applyCommentEvent = useCallback(
    (event: CommentEvent) => {
      const key =
        event.type === 'comment:upsert'
          ? `upsert:${event.comment.id}`
          : `delete:${event.commentId}`
      if (appliedEvents.current.has(key)) return
      appliedEvents.current.add(key)
      forgetOldestApplied(appliedEvents.current)

      if (event.type === 'comment:upsert') {
        const { comment } = event
        bumpCount(comment.expenseId, 1)
        setThreads((prev) => {
          const current = prev[comment.expenseId]
          if (!current) return prev // not open; count bump is enough
          if (current.some((c) => c.id === comment.id)) return prev
          return { ...prev, [comment.expenseId]: sortByCreated([...current, comment]) }
        })
      } else {
        bumpCount(event.expenseId, -1)
        setThreads((prev) => {
          const current = prev[event.expenseId]
          if (!current) return prev
          return {
            ...prev,
            [event.expenseId]: current.filter((c) => c.id !== event.commentId),
          }
        })
      }
    },
    [bumpCount],
  )

  const value = useMemo<CommentsContextValue>(
    () => ({ counts, threads, ensureCounts, ensureThread, add, remove, applyCommentEvent }),
    [counts, threads, ensureCounts, ensureThread, add, remove, applyCommentEvent],
  )

  return <CommentsContext.Provider value={value}>{children}</CommentsContext.Provider>
}

export function useComments(): CommentsContextValue {
  const ctx = useContext(CommentsContext)
  if (!ctx) throw new Error('useComments must be used within a CommentsProvider')
  return ctx
}

/** Seeds the per-expense comment counts for a trip and returns them. */
export function useCommentCounts(tripId: string): Record<string, number> {
  const { counts, ensureCounts } = useComments()
  useEffect(() => {
    ensureCounts(tripId)
  }, [tripId, ensureCounts])
  return counts
}

/** Lazily loads and returns one expense's thread plus its mutators. */
export function useExpenseComments(tripId: string, expenseId: string) {
  const { threads, ensureThread, add, remove } = useComments()
  useEffect(() => {
    ensureThread(tripId, expenseId)
  }, [tripId, expenseId, ensureThread])
  return useMemo(
    () => ({
      comments: threads[expenseId],
      add: (body: string) => add(tripId, expenseId, body),
      remove: (commentId: string) => remove(tripId, expenseId, commentId),
    }),
    [threads, expenseId, tripId, add, remove],
  )
}
