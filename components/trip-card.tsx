'use client'

import { ArrowRight, MapPin, Receipt, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useCurrentUser } from '@/lib/auth-store'
import { useTripViewers } from '@/lib/realtime-store'
import { formatMoney } from '@/lib/expense-data'
import {
  formatRange,
  memberIdForUser,
  summarize,
  type Trip,
  type TripStatus,
} from '@/lib/trips-data'
import { PersonAvatar } from '@/components/person-avatar'

const STATUS_LABEL: Record<TripStatus, string> = {
  active: 'Active',
  upcoming: 'Upcoming',
  settled: 'Settled',
}

/* Dot color per status; the pill itself stays solid white so the label
   is readable over every cover gradient. */
const STATUS_DOT: Record<TripStatus, string> = {
  active: 'bg-primary',
  upcoming: 'bg-chart-2',
  settled: 'bg-zinc-400',
}

const MAX_AVATARS = 4

export function TripCard({
  trip,
  onOpen,
}: {
  trip: Trip
  onOpen: (id: string) => void
}) {
  const user = useCurrentUser()
  const viewers = useTripViewers(trip.id)
  const s = summarize(trip, memberIdForUser(trip, user.id))
  const owed = s.balance >= 0

  return (
    <button
      onClick={() => onOpen(trip.id)}
      className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card text-left transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative h-32 w-full overflow-hidden">
        <div
          className={cn(
            'absolute inset-0 transition-transform duration-300 group-hover:scale-105',
            trip.cover,
          )}
          aria-hidden
        />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-zinc-800 backdrop-blur">
          <span
            className={cn('size-1.5 rounded-full', STATUS_DOT[trip.status])}
            aria-hidden
          />
          {STATUS_LABEL[trip.status]}
        </span>
        {viewers.length > 0 && (
          <span
            className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-zinc-800 backdrop-blur"
            title={`Viewing now: ${viewers.map((v) => v.name).join(', ')}`}
          >
            <span className="relative flex size-1.5" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-primary" />
            </span>
            {viewers.length} viewing
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate font-semibold text-foreground">{trip.name}</h3>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{trip.location}</span>
            </p>
          </div>
          <ArrowRight
            className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
            aria-hidden
          />
        </div>

        <p className="mt-2 text-xs text-muted-foreground">
          {formatRange(trip.startDate, trip.endDate)}
        </p>

        <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
          <div className="flex -space-x-1.5">
            {trip.people.slice(0, MAX_AVATARS).map((p) => (
              <PersonAvatar
                key={p.id}
                person={p}
                size="sm"
                className="ring-2 ring-card"
              />
            ))}
            {trip.people.length > MAX_AVATARS && (
              <span className="flex size-5 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground ring-2 ring-card">
                +{trip.people.length - MAX_AVATARS}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Receipt className="size-3.5" aria-hidden />
              {formatMoney(s.total)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5" aria-hidden />
              {s.members}
            </span>
          </div>
        </div>

        <div className="mt-3 flex items-baseline justify-between">
          <span className="text-xs text-muted-foreground">
            {s.balance === 0
              ? 'All settled'
              : owed
                ? 'You are owed'
                : 'You owe'}
          </span>
          <span
            className={cn(
              'font-mono text-sm font-semibold tabular-nums',
              s.balance === 0
                ? 'text-muted-foreground'
                : owed
                  ? 'text-primary'
                  : 'text-destructive',
            )}
          >
            {s.balance === 0
              ? '—'
              : `${owed ? '+' : '-'}${formatMoney(Math.abs(s.balance))}`}
          </span>
        </div>
      </div>
    </button>
  )
}
