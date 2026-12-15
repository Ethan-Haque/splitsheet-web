'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import { TransitionLink } from '@/components/transition-link'
import { useRouter, useSearchParams } from 'next/navigation'
import { CenteredNote } from '@/components/centered-note'
import { ExpenseSplitter } from '@/components/expense-splitter'
import { Button, buttonVariants } from '@/components/ui/button'
import { parseSheetParam, parseViewParam, tripPath, type TripView } from '@/lib/routes'
import { useTrips } from '@/lib/trips-store'
import { settleViewTransition, withViewTransition } from '@/lib/view-transition'
import { usePageRouter } from '@/lib/page-transition'

/**
 * Settling has to happen before the browser paints, or a frame of the new DOM
 * renders underneath the still-frozen capture and reads as a flash. This
 * component prerenders, and useLayoutEffect has no server equivalent.
 */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

/*
 * Sheet tabs and views only change the query string of a page that is already
 * on screen, so they go through the native history API rather than the router.
 * Next keeps useSearchParams in step with pushState/replaceState, and skips the
 * server round trip a router navigation makes for the new URL's payload. That
 * round trip was a serverless function call per tab switch, and offline it
 * failed into a full page load that dropped whatever was open.
 */
function replaceUrl(url: string) {
  window.history.replaceState(null, '', url)
}

function pushUrl(url: string) {
  window.history.pushState(null, '', url)
}

/** Binds a trip route (/trips/[tripId]?sheet=<memberId>&view=<view>) to the workspace. */
export function TripScreen({ tripId }: { tripId: string }) {
  const router = useRouter()
  const pageRouter = usePageRouter()
  const searchParams = useSearchParams()
  const { openTrip, openTripStatus, openTripError, setOpenTripId, reloadOpenTrip } =
    useTrips()

  const sheetParam = searchParams.get('sheet')
  const viewParam = searchParams.get('view')
  // Whether the open view is a history entry we pushed, and can pop back off.
  const pushedViewRef = useRef(false)

  useEffect(() => {
    setOpenTripId(tripId)
    return () => setOpenTripId(null)
  }, [tripId, setOpenTripId])

  const ready = openTripStatus === 'ready' && openTrip?.id === tripId

  useBeforePaint(() => {
    // The params drive what's on screen, so this is the point where a pending
    // sheet cross-fade has its new DOM to capture. Arriving on the route, wait
    // for the trip itself: settling on the loading note would capture a page
    // with no sheet in it, and a morph into the sheet (New trip's dialog) would
    // have nothing to land on. A trip that never loads is capped by the
    // transition's own timeout.
    if (ready) settleViewTransition()
    if (!viewParam) pushedViewRef.current = false
  }, [sheetParam, viewParam, ready])

  if (openTripStatus === 'notFound') {
    return (
      <CenteredNote>
        <span>Trip not found — it may have been deleted, or you were removed.</span>
        <TransitionLink href="/" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Back to dashboard
        </TransitionLink>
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

  const activePersonId = parseSheetParam(trip, sheetParam)
  const activeView = parseViewParam(viewParam)

  function selectSheet(personId: string | null) {
    if (personId === activePersonId && !activeView) return
    // replaceState keeps high-frequency tab switches out of history: the URL
    // always names the open sheet, and Back returns to the dashboard. Picking
    // a tab also closes whatever view was layered over it.
    const url = tripPath(tripId, personId)
    withViewTransition(url, () => replaceUrl(url))
  }

  function openView(view: TripView) {
    const url = tripPath(tripId, sheetParam, view)
    if (activeView) {
      // Swapping between views reuses the entry instead of stacking them.
      withViewTransition(url, () => replaceUrl(url))
    } else {
      pushedViewRef.current = true
      withViewTransition(url, () => pushUrl(url))
    }
  }

  function closeView() {
    if (pushedViewRef.current) {
      // Where back() lands is the history stack's to say, not ours.
      withViewTransition(null, () => router.back())
    } else {
      // Deep-linked straight into the view: strip the param rather than
      // popping, which would leave the app entirely.
      const url = tripPath(tripId, sheetParam)
      withViewTransition(url, () => replaceUrl(url))
    }
  }

  return (
    <ExpenseSplitter
      key={trip.id}
      trip={trip}
      activePersonId={activePersonId}
      activeView={activeView}
      onSelectSheet={selectSheet}
      onOpenView={openView}
      onCloseView={closeView}
      onBack={() => pageRouter.push('/')}
    />
  )
}
