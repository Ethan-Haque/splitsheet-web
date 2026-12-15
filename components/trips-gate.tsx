'use client'

import { CenteredNote } from '@/components/centered-note'
import { Button } from '@/components/ui/button'
import { useTrips } from '@/lib/trips-store'

/**
 * Holds the dashboard back until the first summaries fetch resolves (or
 * fails). Only the dashboard needs the list: a trip deep link renders without
 * it, so its trip fetch runs alongside the summaries one instead of after it.
 */
export function TripsGate({ children }: { children: React.ReactNode }) {
  const { summariesLoaded, loadError, reloadTrips } = useTrips()

  if (loadError) {
    return (
      <CenteredNote>
        <span>{loadError}</span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => reloadTrips().catch(() => {})}
        >
          Retry
        </Button>
      </CenteredNote>
    )
  }
  if (!summariesLoaded) return <CenteredNote>Loading your trips…</CenteredNote>

  return <>{children}</>
}
