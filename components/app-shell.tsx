'use client'

import { useState } from 'react'
import { Dashboard } from '@/components/dashboard'
import { ExpenseSplitter } from '@/components/expense-splitter'
import { TripsProvider, useTrips } from '@/lib/trips-store'
import { tripById } from '@/lib/trips-data'

export function AppShell() {
  return (
    <TripsProvider>
      <Shell />
    </TripsProvider>
  )
}

function Shell() {
  const { trips } = useTrips()
  const [openTripId, setOpenTripId] = useState<string | null>(null)

  const trip = openTripId ? tripById(trips, openTripId) : undefined

  if (trip) {
    return (
      <ExpenseSplitter
        key={trip.id}
        trip={trip}
        onBack={() => setOpenTripId(null)}
      />
    )
  }

  return <Dashboard onOpenTrip={setOpenTripId} />
}
