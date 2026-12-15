'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronLeft, ChevronRight, Link, Plus, SearchX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useCurrentUser } from '@/lib/auth-store'
import { canPlanSettleUps, mySettleUps, totalsByCurrency } from '@/lib/home-money'
import { useTrips } from '@/lib/trips-store'
import type { TripStatus } from '@/lib/trips-data'
import { ActivityPanel } from '@/components/home/activity-panel'
import { FriendsPanel } from '@/components/home/friends-panel'
import { HomeHeader } from '@/components/home/home-header'
import { JoinTripRow } from '@/components/home/join-trip-row'
import { MoneySummary } from '@/components/home/money-summary'
import { SettleUpPanel } from '@/components/home/settle-up-panel'
import { WelcomeEmpty } from '@/components/home/welcome-empty'
import { TripsTable } from '@/components/trip-card'
import { CreateTripDialog } from '@/components/create-trip/create-trip-dialog'
import { CREATE_PANEL_VT } from '@/components/create-trip/create-trip-flow'
import { withSyncViewTransition } from '@/lib/view-transition'
import { useSettlePageTransition } from '@/lib/page-transition'

/** Trips shown per page in the dashboard list. */
const TRIPS_PER_PAGE = 10

type Filter = 'all' | TripStatus

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'settled', label: 'Settled' },
]

/** The query flag that marks the New trip dialog as open, so Back closes it. */
const CREATE_PARAM = 'new'

function createParamPresent(): boolean {
  return new URLSearchParams(window.location.search).has(CREATE_PARAM)
}

/**
 * The New trip dialog's open state, kept in the URL (`/?new`) so the browser's
 * Back closes it and a reload reopens it. Opening grows the clicked button
 * into the dialog, and closing shrinks it back, through a View Transition that
 * hands the panel's transition name between the two.
 */
function useCreateTripDialog() {
  // Read once on mount: the dashboard renders client-side only, behind auth.
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && createParamPresent())
  // Mirrors `open` for the popstate listener, which outlives any one render.
  const openRef = useRef(false)
  const trigger = useRef<HTMLElement | null>(null)
  // Whether we pushed the history entry, so closing can pop it instead of
  // leaving a dead /?new behind for Back to land on.
  const pushed = useRef(false)
  // Escape in a field and the dialog's own cancel can both ask to close for
  // one key press; only the first may pop history.
  const closing = useRef(false)

  useEffect(() => {
    openRef.current = open
    if (!open) closing.current = false
  }, [open])

  const animate = useCallback((next: boolean) => {
    const el = trigger.current?.isConnected ? trigger.current : null
    withSyncViewTransition({
      kind: next ? 'create-open' : 'create-close',
      before: () => {
        if (next && el) el.style.viewTransitionName = CREATE_PANEL_VT
      },
      update: () => {
        if (el) {
          el.style.viewTransitionName = next ? '' : CREATE_PANEL_VT
          // The dialog grew out of the button, so the button is gone while it
          // is open. Shown again before the dialog closes, so its focus can
          // return there and the close can shrink into it. Button's
          // `transition-all` would hold `hidden` off for its duration, long
          // enough for the morph to capture the button behind the dialog.
          el.style.transition = next ? 'none' : ''
          el.style.visibility = next ? 'hidden' : ''
        }
        flushSync(() => setOpen(next))
      },
      after: () => {
        if (el) el.style.viewTransitionName = ''
      },
    })
  }, [])

  useEffect(() => {
    const onPop = () => {
      const next = createParamPresent()
      if (!next) pushed.current = false
      if (openRef.current !== next) animate(next)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [animate])

  const openFrom = useCallback(
    (el: HTMLElement | null) => {
      trigger.current = el
      closing.current = false
      window.history.pushState(null, '', `${window.location.pathname}?${CREATE_PARAM}`)
      pushed.current = true
      animate(true)
    },
    [animate],
  )

  const close = useCallback(() => {
    if (closing.current || !openRef.current) return
    closing.current = true
    if (pushed.current) {
      // popstate runs the animated close.
      window.history.back()
      return
    }
    // Arrived on /?new directly: drop the flag in place.
    window.history.replaceState(null, '', window.location.pathname)
    animate(false)
  }, [animate])

  return { open, openFrom, close }
}

export function Dashboard({
  onOpenTrip,
  onTripCreated,
}: {
  onOpenTrip: (tripId: string) => void
  /** Leave for the new trip. Replaces the dialog's history entry. */
  onTripCreated: (tripId: string) => void
}) {
  // Mounted only once TripsGate has the summaries: the page is ready to land on.
  useSettlePageTransition()
  const createDialog = useCreateTripDialog()
  const onCreateTrip = (e: React.MouseEvent<HTMLElement>) => createDialog.openFrom(e.currentTarget)
  const { summaries, joinTripByCode } = useTrips()
  const user = useCurrentUser()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [joining, setJoining] = useState(false)
  const [page, setPage] = useState(1)

  const isNew = summaries.length === 0
  const totals = useMemo(() => totalsByCurrency(summaries), [summaries])
  const settleUps = useMemo(() => mySettleUps(summaries), [summaries])
  const showSettleUps = useMemo(() => canPlanSettleUps(summaries), [summaries])

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: summaries.length, active: 0, upcoming: 0, settled: 0 }
    for (const t of summaries) c[t.status]++
    return c
  }, [summaries])

  const visibleTrips = useMemo(() => {
    const q = query.trim().toLowerCase()
    return summaries
      .filter((t) => filter === 'all' || t.status === filter)
      .filter(
        (t) => q === '' || t.name.toLowerCase().includes(q) || t.location.toLowerCase().includes(q),
      )
  }, [summaries, filter, query])

  const currencyByTrip = useMemo(
    () => new Map(summaries.map((t) => [t.id, t.currencyCode])),
    [summaries],
  )

  // The filter/search handlers reset to page 1; here we only clamp, so a trip
  // added or removed on the current page can't strand us past the last page.
  const pageCount = Math.max(1, Math.ceil(visibleTrips.length / TRIPS_PER_PAGE))
  const safePage = Math.min(page, pageCount)
  const pagedTrips = visibleTrips.slice((safePage - 1) * TRIPS_PER_PAGE, safePage * TRIPS_PER_PAGE)

  const actions = (
    <>
      <Button
        variant="outline"
        onClick={() => setJoining((j) => !j)}
        aria-expanded={joining}
        className="h-9 gap-1.5 px-3.5"
      >
        <Link className="size-4" aria-hidden />
        Join with link
      </Button>
      <Button onClick={onCreateTrip} className="h-9 gap-1.5 px-3.5">
        <Plus className="size-4" aria-hidden />
        New trip
      </Button>
    </>
  )

  const joinRow = joining && (
    <JoinTripRow
      onJoin={async (code) => {
        const tripId = await joinTripByCode(code)
        setJoining(false)
        onOpenTrip(tripId)
      }}
      onClose={() => setJoining(false)}
    />
  )

  return (
    <div className="min-h-dvh bg-background">
      <HomeHeader
        showSearch={!isNew}
        query={query}
        onQueryChange={(q) => {
          setQuery(q)
          setPage(1)
        }}
      />

      {/* Bottom padding below sm clears the sticky action bar. */}
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6 sm:pb-12 sm:pt-8">
        {isNew ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem]">
            <div className="flex flex-col gap-4">
              <WelcomeEmpty
                displayName={user.displayName}
                onCreateTrip={onCreateTrip}
                onJoin={() => setJoining(true)}
              />
              {joinRow}
            </div>
            <aside>
              <FriendsPanel />
            </aside>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem] lg:gap-8">
            <div className="flex min-w-0 flex-col gap-6">
              <div className="flex flex-col gap-4">
                <MoneySummary
                  displayName={user.displayName}
                  tripCount={summaries.length}
                  totals={totals}
                  actions={actions}
                />
                {joinRow}
              </div>

              {/* Below lg, settle-up sits right under the money it explains. */}
              {showSettleUps && (
                <div className="lg:hidden">
                  <SettleUpPanel lines={settleUps} />
                </div>
              )}

              <section aria-labelledby="trips-title">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id="trips-title" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Your trips
                  </h2>
                  <div className="flex gap-0.5 rounded-md border border-border bg-muted/60 p-0.5" role="group" aria-label="Filter trips">
                    {FILTERS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={filter === f.id}
                        onClick={() => {
                          setFilter(f.id)
                          setPage(1)
                        }}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors',
                          filter === f.id
                            ? 'bg-card text-foreground shadow-xs ring-1 ring-border'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {f.label}
                        <span className="font-mono tabular-nums text-muted-foreground">{counts[f.id]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {pagedTrips.length > 0 && (
                  <div className="mt-3">
                    <TripsTable trips={pagedTrips} allTrips={visibleTrips} onOpen={onOpenTrip} />
                  </div>
                )}

                {visibleTrips.length === 0 && (
                  <div className="mt-3 flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                    <SearchX className="size-5" aria-hidden />
                    {query.trim() ? 'No trips match your search.' : 'No trips here yet.'}
                  </div>
                )}

                {pageCount > 1 && (
                  <nav aria-label="Trip pages" className="mt-6 flex items-center justify-between">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={safePage <= 1}
                    >
                      <ChevronLeft className="size-4" aria-hidden />
                      Previous
                    </Button>
                    <span className="text-xs text-muted-foreground" aria-live="polite">
                      Page {safePage} of {pageCount}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1"
                      onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                      disabled={safePage >= pageCount}
                    >
                      Next
                      <ChevronRight className="size-4" aria-hidden />
                    </Button>
                  </nav>
                )}
              </section>
            </div>

            <aside className="flex flex-col gap-8">
              {showSettleUps && (
                <div className="hidden lg:block">
                  <SettleUpPanel lines={settleUps} />
                </div>
              )}
              <ActivityPanel currencyByTrip={currencyByTrip} />
              <FriendsPanel />
            </aside>
          </div>
        )}
      </main>

      {createDialog.open && (
        <CreateTripDialog onCreated={onTripCreated} onClose={createDialog.close} />
      )}

      {/* Thumb-reach actions below sm; from sm up they live in the money card. */}
      {!isNew && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/90 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:hidden">
          <div className="mx-auto flex max-w-md gap-2 [&>button]:flex-1">{actions}</div>
        </div>
      )}
    </div>
  )
}
