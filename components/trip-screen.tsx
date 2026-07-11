'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { CenteredNote } from '@/components/centered-note'
import { ExpenseSplitter } from '@/components/expense-splitter'
import { Button, buttonVariants } from '@/components/ui/button'
import { parseSheetParam, tripPath } from '@/lib/routes'
import { useTrips } from '@/lib/trips-store'

/** Binds a trip route (/trips/[tripId]?sheet=<memberId>) to the workspace. */
export function TripScreen({ tripId }: { tripId: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { openTrip, openTripStatus, openTripError, setOpenTripId, reloadOpenTrip } =
    useTrips()

  useEffect(() => {
    setOpenTripId(tripId)
    return () => setOpenTripId(null)
  }, [tripId, setOpenTripId])

  if (openTripStatus === 'notFound') {
    return (
      <CenteredNote>
        <span>Trip not found — it may have been deleted, or you were removed.</span>
        <Link href="/" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Back to dashboard
        </Link>
      </CenteredNote>
    )
  }

  if (openTripStatus === 'error') {
    return (
      <CenteredNote>
        <span>{openTripError ?? 'Something went wrong loading this trip.'}</span>
        <Button variant="outline" size="sm" onClick={reloadOpenTrip}>
          Retry
        </Button>
      </CenteredNote>
    )
  }

  const trip = openTripStatus === 'ready' && openTrip?.id === tripId ? openTrip : null
  if (!trip) return <CenteredNote>Loading trip…</CenteredNote>

  const activePersonId = parseSheetParam(trip, searchParams.get('sheet'))

  return (
    <ExpenseSplitter
      key={trip.id}
      trip={trip}
      activePersonId={activePersonId}
      // replace() keeps high-frequency tab switches out of history: the URL
      // always names the open sheet, and Back returns to the dashboard.
      onSelectSheet={(personId) =>
        router.replace(tripPath(trip.id, personId), { scroll: false })
      }
      onBack={() => router.push('/')}
    />
  )
}
