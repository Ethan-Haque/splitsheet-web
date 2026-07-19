'use client'

import { useEffect, useMemo, useState } from 'react'
import NextLink from 'next/link'
import {
  ChevronLeft,
  ChevronRight,
  Link,
  LogOut,
  Plus,
  Search,
  Table2,
  UserPlus,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { useErrorToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { api, ApiError, errorMessage, type ActivityItem } from '@/lib/api'
import { parseInviteInput } from '@/lib/invites'
import { tripPath } from '@/lib/routes'
import { useAuth, useCurrentUser } from '@/lib/auth-store'
import { formatMoney, type ChartColor } from '@/lib/expense-data'
import { useFriends } from '@/lib/friends-store'
import { useTrips } from '@/lib/trips-store'
import { CHART_BG, friendColor, PersonAvatar } from '@/components/person-avatar'
import { ThemeToggle } from '@/components/theme-toggle'
import { submitKeys } from '@/components/money-input'
import { TripCard } from '@/components/trip-card'
import type { TripStatus } from '@/lib/trips-data'

/** Trips shown per page in the dashboard grid (a 2-column grid → 4 rows). */
const TRIPS_PER_PAGE = 8

type Filter = 'all' | TripStatus

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All trips' },
  { id: 'active', label: 'Active' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'settled', label: 'Settled' },
]

export function Dashboard({
  onOpenTrip,
  onCreateTrip,
}: {
  onOpenTrip: (tripId: string) => void
  onCreateTrip: () => void
}) {
  const { summaries, joinTripByCode } = useTrips()
  const user = useCurrentUser()
  const { logout } = useAuth()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [joining, setJoining] = useState(false)
  const [page, setPage] = useState(1)

  const activity = useActivityFeed()

  const tripCount = `${summaries.length} ${summaries.length === 1 ? 'trip' : 'trips'}`

  // Note: balances are summed across trips regardless of currency; with
  // mixed-currency trips this strip is an approximation formatted as USD.
  const totals = useMemo(() => {
    let owed = 0
    let owe = 0
    for (const trip of summaries) {
      if (trip.myBalance > 0) owed += trip.myBalance
      else owe += trip.myBalance
    }
    return { owed, owe: Math.abs(owe), net: owed + owe }
  }, [summaries])

  const visibleTrips = useMemo(() => {
    return summaries
      .filter((t) => filter === 'all' || t.status === filter)
      .filter(
        (t) =>
          query.trim() === '' ||
          t.name.toLowerCase().includes(query.toLowerCase()) ||
          t.location.toLowerCase().includes(query.toLowerCase()),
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
  const pagedTrips = visibleTrips.slice(
    (safePage - 1) * TRIPS_PER_PAGE,
    safePage * TRIPS_PER_PAGE,
  )

  return (
    <div className="min-h-dvh bg-background">
      {/* Top navigation */}
      <header className="sticky top-0 z-10 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Table2 className="size-5" aria-hidden />
            </span>
            <span className="hidden text-base font-semibold tracking-tight text-foreground sm:inline">
              Splitsheet
            </span>
          </div>

          <div className="relative ml-auto w-full max-w-xs flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Search trips"
              aria-label="Search trips"
              className="w-full rounded-md border border-border bg-background py-1.5 pl-8 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring"
            />
          </div>

          <ThemeToggle />
          <span
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-chart-1 text-sm font-semibold text-white"
            title={user.displayName}
            aria-label={`Signed in as ${user.displayName}`}
          >
            {user.displayName.slice(0, 1).toUpperCase()}
          </span>
          <button
            onClick={() => logout().catch(() => {})}
            aria-label="Sign out"
            title="Sign out"
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Greeting */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground text-balance sm:text-3xl">
              Welcome back, {user.displayName}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {`${tripCount} · here's where your money stands.`}
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              variant="outline"
              onClick={() => setJoining((j) => !j)}
              aria-expanded={joining}
              className="gap-1.5"
            >
              <Link className="size-4" aria-hidden />
              Join with link
            </Button>
            <Button onClick={onCreateTrip} className="gap-1.5">
              <Plus className="size-4" aria-hidden />
              New trip
            </Button>
          </div>
        </div>

        {joining && (
          <JoinTripRow
            onJoin={async (code) => {
              const tripId = await joinTripByCode(code)
              setJoining(false)
              onOpenTrip(tripId)
            }}
            onClose={() => setJoining(false)}
          />
        )}

        {/* Stat strip */}
        <section
          aria-label="Balance summary"
          className="mt-6 grid grid-cols-1 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0"
        >
          <Stat label="You're owed" value={formatMoney(totals.owed)} tone="positive" />
          <Stat label="You owe" value={formatMoney(totals.owe)} tone="negative" />
          <Stat
            label="Net balance"
            value={`${totals.net >= 0 ? '+' : '-'}${formatMoney(Math.abs(totals.net))}`}
            tone={totals.net >= 0 ? 'positive' : 'negative'}
          />
        </section>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_20rem]">
          {/* Trips */}
          <section aria-label="Your trips">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Your trips
              </h2>
              <div className="flex flex-wrap gap-1">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => {
                      setFilter(f.id)
                      setPage(1)
                    }}
                    className={cn(
                      'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                      filter === f.id
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {pagedTrips.map((trip) => (
                <TripCard key={trip.id} trip={trip} onOpen={onOpenTrip} />
              ))}
            </div>

            {visibleTrips.length === 0 && (
              <p className="mt-8 rounded-lg border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                No trips match your search.
              </p>
            )}

            {pageCount > 1 && (
              <nav
                aria-label="Trip pages"
                className="mt-6 flex items-center justify-between"
              >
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

          <aside className="flex flex-col gap-8">
            <FriendsSection />

            {/* Activity feed */}
            <section aria-label="Recent activity">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Recent activity
              </h2>
            <ol className="mt-4 overflow-hidden rounded-lg border border-border bg-card">
              {activity.length === 0 && (
                <li className="px-3 py-3 text-sm text-muted-foreground">
                  Nothing yet — activity from your trips shows up here.
                </li>
              )}
              {activity.map((item) => {
                const { action, detail } = activityLine(item)
                return (
                  <li
                    key={item.id}
                    className="border-b border-border last:border-b-0"
                  >
                    <NextLink
                      href={tripPath(item.tripId)}
                      className="flex items-start gap-3 px-3 py-3 transition-colors hover:bg-muted/60 focus:outline-none focus-visible:bg-muted/60"
                    >
                      <PersonAvatar
                        person={{
                          id: item.id,
                          name: item.actorName,
                          color: (item.actorColor ?? 1) as ChartColor,
                        }}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug text-foreground">
                          <span className="font-medium">{item.actorName}</span>{' '}
                          <span className="text-muted-foreground">{action}</span>
                          {detail && (
                            <>
                              {' '}
                              <span className="text-foreground">{detail}</span>
                            </>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {item.tripName}
                        </p>
                      </div>
                      {item.amount != null && (
                        <span className="shrink-0 font-mono text-sm tabular-nums text-foreground">
                          {formatMoney(item.amount, currencyByTrip.get(item.tripId))}
                        </span>
                      )}
                    </NextLink>
                  </li>
                )
              })}
            </ol>
            </section>
          </aside>
        </div>
      </main>
    </div>
  )
}

/** Server-side activity feed: fetched on mount and re-fetched on focus. */
function useActivityFeed(limit = 6): ActivityItem[] {
  const [items, setItems] = useState<ActivityItem[]>([])
  useEffect(() => {
    let cancelled = false
    const load = () =>
      api
        .listActivity(limit)
        .then((res) => {
          if (!cancelled) setItems(res.items)
        })
        .catch(() => {
          // Keep whatever we have; the feed is not load-bearing.
        })
    void load()
    const onFocus = () => void load()
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      window.removeEventListener('focus', onFocus)
    }
  }, [limit])
  return items
}

/** Human phrasing for a feed entry: "{actor} {action} {detail}". */
function activityLine(item: ActivityItem): { action: string; detail: string } {
  const pair =
    item.fromName && item.targetName ? `${item.fromName} → ${item.targetName}` : ''
  switch (item.type) {
    case 'expense.added':
      return { action: 'added', detail: item.description ?? '' }
    case 'expense.updated':
      return { action: 'updated', detail: item.description ?? '' }
    case 'expense.deleted':
      return { action: 'deleted', detail: item.description ?? '' }
    case 'expenses.imported':
      return {
        action: 'imported',
        detail: `${item.count ?? 0} ${item.count === 1 ? 'expense' : 'expenses'}`,
      }
    case 'charge.added':
      return { action: 'added a charge', detail: item.description ?? pair }
    case 'charge.updated':
      return { action: 'updated a charge', detail: item.description ?? pair }
    case 'charge.deleted':
      return { action: 'deleted a charge', detail: item.description ?? '' }
    case 'settlement.added':
      return { action: 'recorded a payment', detail: pair }
    case 'settlement.updated':
      return { action: 'updated a payment', detail: pair }
    case 'settlement.deleted':
      return { action: 'deleted a payment', detail: '' }
    case 'member.added':
      return { action: 'added', detail: item.targetName ?? '' }
    case 'member.removed':
      return { action: 'removed', detail: item.targetName ?? '' }
    case 'member.joined':
      return { action: 'joined the trip', detail: '' }
    default:
      return { action: item.type, detail: item.description ?? '' }
  }
}

function JoinTripRow({
  onJoin,
  onClose,
}: {
  onJoin: (code: string) => Promise<void>
  onClose: () => void
}) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function join() {
    const parsed = parseInviteInput(code)
    if (!parsed || busy) return
    setBusy(true)
    setError(null)
    try {
      await onJoin(parsed)
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 404
          ? "That invite link doesn't work or has expired."
          : errorMessage(err),
      )
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 rounded-lg border border-border bg-card p-3">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={submitKeys(join, onClose)}
          placeholder="Paste an invite link or code"
          aria-label="Invite link or code"
          className="w-full max-w-xs rounded-md border border-border bg-background px-3 py-1.5 font-mono text-sm text-foreground outline-none placeholder:font-sans placeholder:text-muted-foreground focus:border-ring"
        />
        <Button size="sm" onClick={join} disabled={busy || code.trim() === ''}>
          {busy ? 'Joining…' : 'Join'}
        </Button>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close">
          <X className="size-4" aria-hidden />
        </Button>
      </div>
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
    </div>
  )
}

function FriendsSection() {
  const { friends, loaded, loadError, addFriend, removeFriend, reloadFriends } =
    useFriends()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirm = useConfirm()
  const toastError = useErrorToast()

  async function add() {
    const trimmed = email.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError(null)
    try {
      await addFriend(trimmed)
      setEmail('')
    } catch (err) {
      setError(
        err instanceof ApiError && err.fields?.email
          ? err.fields.email
          : errorMessage(err),
      )
    } finally {
      setBusy(false)
    }
  }

  async function remove(friendId: string, name: string) {
    const ok = await confirm({
      title: `Remove ${name} from your friends?`,
      confirmLabel: 'Remove',
      destructive: true,
    })
    if (ok) removeFriend(friendId).catch(toastError)
  }

  return (
    <section aria-label="Friends">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Friends
      </h2>
      <div className="mt-4 overflow-hidden rounded-lg border border-border bg-card">
        {loadError ? (
          <div className="flex items-center justify-between gap-2 px-3 py-3 text-sm text-muted-foreground">
            <span>Couldn&apos;t load friends.</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => reloadFriends().catch(() => {})}
            >
              Retry
            </Button>
          </div>
        ) : !loaded ? (
          <p className="px-3 py-3 text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            {friends.length === 0 && (
              <p className="px-3 py-3 text-sm text-muted-foreground">
                Add friends by email to pull them straight onto your trips.
              </p>
            )}
            <ul>
              {friends.map((f) => (
                <li
                  key={f.id}
                  className="group flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0"
                >
                  <FriendAvatar name={f.displayName} color={friendColor(f.id)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {f.displayName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {f.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void remove(f.id, f.displayName)}
                    aria-label={`Remove ${f.displayName}`}
                    className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t border-border bg-muted/40 p-3">
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={submitKeys(add, () => setEmail(''))}
                  placeholder="friend@example.com"
                  aria-label="Friend's email"
                  className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring"
                />
                <Button
                  size="sm"
                  onClick={add}
                  disabled={busy || email.trim() === ''}
                  className="gap-1"
                >
                  <UserPlus className="size-3.5" aria-hidden />
                  Add
                </Button>
              </div>
              {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
            </div>
          </>
        )}
      </div>
    </section>
  )
}

function FriendAvatar({ name, color }: { name: string; color: ChartColor }) {
  return (
    <span
      className={cn(
        'inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white',
        CHART_BG[color],
      )}
      aria-hidden
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  )
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone: 'positive' | 'negative'
}) {
  return (
    <div className="px-5 py-4">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div
        className={cn(
          'mt-1 font-mono text-2xl font-semibold tabular-nums',
          tone === 'positive' ? 'text-primary' : 'text-destructive',
        )}
      >
        {value}
      </div>
    </div>
  )
}
