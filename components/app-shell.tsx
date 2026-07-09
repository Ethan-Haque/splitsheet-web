'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { AuthScreen } from '@/components/auth-screen'
import { Dashboard } from '@/components/dashboard'
import { ExpenseSplitter } from '@/components/expense-splitter'
import { LegacyImportPrompt } from '@/components/legacy-import-prompt'
import { AuthProvider, useAuth } from '@/lib/auth-store'
import { FriendsProvider } from '@/lib/friends-store'
import { TripsProvider, useTrips } from '@/lib/trips-store'
import { tripById } from '@/lib/trips-data'

export function AppShell() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  )
}

function AuthGate() {
  const { status } = useAuth()

  if (status === 'loading') return <CenteredNote>Loading…</CenteredNote>
  if (status === 'signedOut') return <AuthScreen />

  return (
    <TripsProvider>
      <FriendsProvider>
        <Shell />
        <LegacyImportPrompt />
      </FriendsProvider>
    </TripsProvider>
  )
}

function Shell() {
  const { trips, loaded, loadError, reloadTrips } = useTrips()
  const [openTripId, setOpenTripId] = useState<string | null>(null)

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
  if (!loaded) return <CenteredNote>Loading your trips…</CenteredNote>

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

function CenteredNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background text-sm text-muted-foreground">
      {children}
    </div>
  )
}
