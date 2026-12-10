'use client'

import { AuthScreen } from '@/components/auth-screen'
import { CenteredNote } from '@/components/centered-note'
import { LegacyImportPrompt } from '@/components/legacy-import-prompt'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-store'
import { CommentsProvider } from '@/lib/comments-store'
import { FriendsProvider } from '@/lib/friends-store'
import { RealtimeProvider } from '@/lib/realtime-store'
import { TripsProvider, useTrips } from '@/lib/trips-store'

/**
 * Auth gate for the signed-in app. Renders in place of the children, so a
 * deep link like /trips/abc survives the gate: after sign-in the layout
 * re-renders the same URL with the app providers mounted.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { status } = useAuth()

  if (status === 'loading') return <CenteredNote>Loading…</CenteredNote>
  if (status === 'signedOut') {
    // The landing page's sign-up links arrive as /?signup. Auth resolves on the
    // client only (status starts at 'loading'), so window is safe to read here
    // and useSearchParams' Suspense requirement is avoided.
    const { pathname, search } = window.location
    const signup = new URLSearchParams(search).has('signup')
    // A new account signs in from its emailed link, in what may be another
    // tab; carrying the deep link through keeps it from landing on /.
    const next = pathname === '/' ? undefined : pathname + search
    return <AuthScreen defaultMode={signup ? 'register' : 'login'} next={next} />
  }

  return (
    <TripsProvider>
      {/* Inside TripsProvider: the realtime store applies server events to
          trip state, and needs the signed-in user from the auth gate above.
          CommentsProvider wraps it so the realtime store can forward comment
          events into the (money-model-independent) comment threads. */}
      <CommentsProvider>
        <RealtimeProvider>
          <FriendsProvider>
            <TripsGate>{children}</TripsGate>
            <LegacyImportPrompt />
          </FriendsProvider>
        </RealtimeProvider>
      </CommentsProvider>
    </TripsProvider>
  )
}

/** Holds routes back until the first summaries fetch resolves (or fails). */
function TripsGate({ children }: { children: React.ReactNode }) {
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
