'use client'

import { CloudOff, RefreshCw } from 'lucide-react'
import { usePendingAdds, useOnline } from '@/lib/offline-store'

/**
 * A strip under the trip toolbar while offline, or while expenses added
 * offline are still waiting to be sent.
 */
export function OfflineBanner({ tripId }: { tripId: string }) {
  const online = useOnline()
  const waiting = usePendingAdds().filter((q) => q.tripId === tripId && !q.error).length
  if (online && waiting === 0) return null
  const plural = waiting === 1 ? 'expense' : 'expenses'
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 border-b border-border bg-muted px-4 py-1.5 text-center text-xs text-muted-foreground"
    >
      {online ? (
        <>
          <RefreshCw className="size-3.5 animate-spin" aria-hidden />
          Saving {waiting} {plural} added offline…
        </>
      ) : (
        <>
          <CloudOff className="size-3.5" aria-hidden />
          You’re offline. New expenses are kept here and saved when you reconnect
          {waiting > 0 ? ` (${waiting} waiting)` : ''}; other changes need a connection.
        </>
      )}
    </div>
  )
}
