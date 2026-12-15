'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Dashboard } from '@/components/dashboard'
import { TripsGate } from '@/components/trips-gate'
import { tripPath } from '@/lib/routes'
import { usePageRouter } from '@/lib/page-transition'

export default function DashboardPage() {
  const router = useRouter()
  const pageRouter = usePageRouter()

  // Legacy handoff: old invite tabs land on /?trip=<id>. Read from
  // window.location (not useSearchParams) to skip the Suspense requirement.
  useEffect(() => {
    const tripId = new URLSearchParams(window.location.search).get('trip')
    if (tripId) router.replace(tripPath(tripId))
  }, [router])

  return (
    <TripsGate>
      <Dashboard
        onOpenTrip={(tripId) => pageRouter.push(tripPath(tripId))}
        onTripCreated={(tripId) => router.replace(tripPath(tripId))}
      />
    </TripsGate>
  )
}
