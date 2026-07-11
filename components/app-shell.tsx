'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { AuthScreen } from '@/components/auth-screen'
import { CreateTripSheet } from '@/components/create-trip-sheet'
import { Dashboard } from '@/components/dashboard'
import { ExpenseSplitter } from '@/components/expense-splitter'
import { LegacyImportPrompt } from '@/components/legacy-import-prompt'
import { ConfirmProvider } from '@/components/ui/confirm-dialog'
import { ToastProvider } from '@/components/ui/toast'
import { AuthProvider, useAuth } from '@/lib/auth-store'
import { FriendsProvider } from '@/lib/friends-store'
import { TripsProvider, useTrips } from '@/lib/trips-store'
import { tripById } from '@/lib/trips-data'

export function AppShell() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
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

type Screen =
  | { name: 'dashboard' }
  | { name: 'create' }
  | { name: 'trip'; tripId: string }

function Shell() {
  const { trips, loaded, loadError, reloadTrips } = useTrips()
  // The join page hands off with /?trip=<id>. Shell only mounts client-side
  // (behind the signed-in gate), so window is always available here.
  const [screen, setScreen] = useState<Screen>(() => {
    const tripId = new URLSearchParams(window.location.search).get('trip')
    return tripId ? { name: 'trip', tripId } : { name: 'dashboard' }
  })

  // Strip the consumed param so a refresh lands on the dashboard as usual.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', '/')
  }, [])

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

  const openTrip = (tripId: string) => setScreen({ name: 'trip', tripId })
  const toDashboard = () => setScreen({ name: 'dashboard' })

  if (screen.name === 'create') {
    return <CreateTripSheet onCreated={openTrip} onCancel={toDashboard} />
  }

  const trip = screen.name === 'trip' ? tripById(trips, screen.tripId) : undefined

  if (trip) {
    return <ExpenseSplitter key={trip.id} trip={trip} onBack={toDashboard} />
  }

  return (
    <Dashboard
      onOpenTrip={openTrip}
      onCreateTrip={() => setScreen({ name: 'create' })}
    />
  )
}

function CenteredNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background text-sm text-muted-foreground">
      {children}
    </div>
  )
}
