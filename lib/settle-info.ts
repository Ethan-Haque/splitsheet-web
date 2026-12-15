'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { api, type SettleInfo } from '@/lib/api'

/**
 * Per-trip settle-up extras (pay info, reminders sent), shared by every
 * settle-up row on the page so they make one request between them.
 */
const cache = new Map<string, SettleInfo>()
const inflight = new Map<string, Promise<void>>()
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function load(tripId: string, force = false): Promise<void> {
  if (!force && (cache.has(tripId) || inflight.has(tripId))) {
    return inflight.get(tripId) ?? Promise.resolve()
  }
  const p = api
    .getSettleInfo(tripId)
    .then((info) => {
      cache.set(tripId, info)
      emit()
    })
    .catch(() => {
      // Extras only: the plan still works without them.
    })
    .finally(() => inflight.delete(tripId))
  inflight.set(tripId, p)
  return p
}

export function useSettleInfo(tripId: string): {
  info: SettleInfo | undefined
  /** Records a reminder the caller just sent, without a refetch. */
  markReminded: (memberId: string, at: string) => void
} {
  useEffect(() => {
    void load(tripId)
  }, [tripId])
  const info = useSyncExternalStore(
    subscribe,
    () => cache.get(tripId),
    () => undefined,
  )
  const markReminded = useCallback(
    (memberId: string, at: string) => {
      const prev = cache.get(tripId) ?? { payInfo: {}, reminded: {} }
      cache.set(tripId, { ...prev, reminded: { ...prev.reminded, [memberId]: at } })
      emit()
    },
    [tripId],
  )
  return { info, markReminded }
}

/** "3h ago", "just now": how long since a reminder went out. */
export function sinceLabel(iso: string, now = Date.now()): string {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  return `${Math.floor(mins / 60)}h ago`
}
