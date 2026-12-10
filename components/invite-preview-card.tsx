import { MapPin, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { InvitePreview } from '@/lib/api'
import { expiryLabel } from '@/lib/invites'
import { formatRange } from '@/lib/trips-data'
import { PersonAvatar } from '@/components/person-avatar'
import { STATUS_DOT, STATUS_LABEL } from '@/components/trip-card'

/**
 * The trip behind an invite link, as much of it as the public preview endpoint
 * is willing to say. Shaped like `TripCard` so the join page looks like the
 * dashboard the invitee is about to land on — minus every amount and balance,
 * which the payload deliberately never carries.
 */
export function InvitePreviewCard({ preview }: { preview: InvitePreview }) {
  const expiry = expiryLabel(preview.expiresAt)
  const overflow = preview.memberCount - preview.members.length

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card text-left">
      <div className="relative h-24 w-full">
        <div className={cn('absolute inset-0', preview.cover)} aria-hidden />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-zinc-800 backdrop-blur">
          <span
            className={cn('size-1.5 rounded-full', STATUS_DOT[preview.status])}
            aria-hidden
          />
          {STATUS_LABEL[preview.status]}
        </span>
      </div>

      <div className="p-4">
        <h1 className="truncate font-semibold text-foreground">{preview.tripName}</h1>
        {preview.location && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{preview.location}</span>
          </p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          {formatRange(preview.startDate, preview.endDate)}
        </p>

        <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
          <div className="flex -space-x-1.5">
            {preview.members.map((m, i) => (
              <PersonAvatar
                key={i}
                person={{ id: m.name, name: m.name, color: m.color }}
                size="sm"
                className="ring-2 ring-card"
              />
            ))}
            {overflow > 0 && (
              <span className="flex size-5 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground ring-2 ring-card">
                +{overflow}
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Users className="size-3.5" aria-hidden />
            {preview.memberCount}
          </span>
        </div>

        <div className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
          <p className="text-foreground">
            <span className="font-medium">{preview.invitedBy}</span> invited you
          </p>
          {preview.claimName && (
            <p className="mt-1">
              You&apos;ll join as{' '}
              <span className="font-medium text-foreground">{preview.claimName}</span>
            </p>
          )}
          {preview.role === 'viewer' && (
            <p className="mt-1">View-only access: you can follow along and comment.</p>
          )}
          {expiry && <p className="mt-1">{expiry}</p>}
        </div>
      </div>
    </div>
  )
}
