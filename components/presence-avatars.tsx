'use client'

import type { Person, TripData } from '@/lib/expense-data'
import { useTripViewers } from '@/lib/realtime-store'
import type { Viewer } from '@/lib/realtime-events'
import { PersonAvatar, friendColor } from '@/components/person-avatar'

const MAX_AVATARS = 4

/** The trip member behind a viewer, with a stable fallback for edge cases. */
export function viewerPerson(data: TripData, viewer: Viewer): Person {
  return (
    data.people.find((p) => p.userId === viewer.userId) ?? {
      id: viewer.userId,
      name: viewer.name,
      color: friendColor(viewer.userId),
    }
  )
}

/** Who else has this trip open right now, as an overlapping avatar stack. */
export function PresenceAvatars({ tripId, data }: { tripId: string; data: TripData }) {
  const viewers = useTripViewers(tripId)
  if (viewers.length === 0) return null

  const names = viewers.map((v) => v.name).join(', ')
  return (
    <div
      className="flex items-center gap-1.5"
      title={`Viewing now: ${names}`}
    >
      <span className="relative flex size-2" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
        <span className="relative inline-flex size-2 rounded-full bg-primary" />
      </span>
      <div className="flex -space-x-1.5">
        {viewers.slice(0, MAX_AVATARS).map((v) => (
          <PersonAvatar
            key={v.userId}
            person={viewerPerson(data, v)}
            size="sm"
            className="ring-2 ring-card"
          />
        ))}
        {viewers.length > MAX_AVATARS && (
          <span className="flex size-5 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground ring-2 ring-card">
            +{viewers.length - MAX_AVATARS}
          </span>
        )}
      </div>
      <span className="sr-only">Viewing now: {names}</span>
    </div>
  )
}
