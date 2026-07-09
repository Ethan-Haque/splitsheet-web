'use client'

import { useState } from 'react'
import { Copy, Mail, Plus, Ticket, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api, errorMessage, type Friend, type InviteCode } from '@/lib/api'
import { useCurrentUser } from '@/lib/auth-store'
import { useFriends } from '@/lib/friends-store'
import type { Person, TripData } from '@/lib/expense-data'
import { Button, buttonVariants } from '@/components/ui/button'
import { LedgerCard, RowDeleteButton, SheetHeader, Stat } from '@/components/ledger'
import { CHART_BG, friendColor, PersonAvatar } from '@/components/person-avatar'
import {
  AddPersonInput,
  inviteMailto,
  inviteMemberName,
} from '@/components/add-person-input'

/** Codes outlive the sheet; a month is enough for "paste this in our chat". */
const INVITE_EXPIRY_DAYS = 30

type MintedInvite = InviteCode & { forName?: string; forEmail?: string }

export function PeopleSheet({
  tripId,
  data,
  onAddMember,
  onRemoveMember,
  onClose,
}: {
  tripId: string
  data: TripData
  onAddMember: (member: { name: string } | { userId: string }) => Promise<Person>
  onRemoveMember: (memberId: string) => Promise<void>
  onClose: () => void
}) {
  const user = useCurrentUser()
  const { friends, loaded: friendsLoaded } = useFriends()

  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState<MintedInvite | null>(null)
  const [copied, setCopied] = useState(false)

  const addableFriends = friends.filter(
    (f) => !data.people.some((p) => p.userId === f.id),
  )

  /** Row-button actions: failures surface as alerts. */
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch (err) {
      window.alert(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  /** Add-people-input actions: failures propagate for the inline error. */
  async function withBusy(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  async function mint(claimMember?: Person, forEmail?: string) {
    const minted = await api.createInvite(tripId, {
      expiresInDays: INVITE_EXPIRY_DAYS,
      ...(claimMember ? { claimMemberId: claimMember.id } : {}),
    })
    setInvite({ ...minted, forName: claimMember?.name, forEmail })
    setCopied(false)
    try {
      await navigator.clipboard.writeText(minted.code)
      setCopied(true)
    } catch {
      // Clipboard needs a secure context; the code stays visible below.
    }
  }

  function addFriendMember(friend: Friend) {
    if (data.people.some((p) => p.userId === friend.id)) {
      throw new Error(`${friend.displayName} is already on this trip`)
    }
    return withBusy(async () => {
      await onAddMember({ userId: friend.id })
    })
  }

  /** Adds a no-account member for `email` and mints their claim code. */
  function inviteByEmail(email: string) {
    return withBusy(async () => {
      const member = await onAddMember({
        name: inviteMemberName(
          email,
          data.people.map((p) => p.name),
        ),
      })
      await mint(member, email)
    })
  }

  function copyInvite() {
    if (!invite) return
    navigator.clipboard
      .writeText(invite.code)
      .then(() => setCopied(true))
      .catch(() => {})
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <SheetHeader
        title="People"
        subtitle="Everyone splitting this trip's expenses."
      >
        <Stat label="Travelers" value={String(data.people.length)} />
      </SheetHeader>

      <LedgerCard>
        {data.people.map((p) => {
          const isYou = p.userId === user.id
          return (
            <div
              key={p.id}
              className="group flex items-center gap-3 border-b border-border px-3 py-2.5 text-sm last:border-b-0 sm:px-4"
            >
              <PersonAvatar person={p} size="md" />
              <div className="min-w-0 flex-1">
                <span className="truncate font-medium text-foreground">
                  {p.name}
                </span>
              </div>
              <MemberBadge person={p} isYou={isYou} />
              {!p.userId && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void run(() => mint(p))}
                  className="gap-1"
                  title={`Create a code ${p.name} can redeem to claim this spot`}
                >
                  <Ticket className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Invite to claim</span>
                  <span className="sm:hidden">Invite</span>
                </Button>
              )}
              {!isYou && (
                <RowDeleteButton
                  label={`Remove ${p.name}`}
                  onClick={() => {
                    if (!window.confirm(`Remove ${p.name} from this trip?`)) return
                    void run(() => onRemoveMember(p.id))
                  }}
                />
              )}
            </div>
          )
        })}
      </LedgerCard>

      {/* Add people */}
      <div className="mt-6 rounded-lg border border-border bg-card p-4">
        <h3 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Add people
        </h3>
        {!friendsLoaded ? (
          <p className="mt-2 text-xs text-muted-foreground">Loading friends…</p>
        ) : (
          addableFriends.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {addableFriends.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void addFriendMember(f).catch((err) =>
                      window.alert(errorMessage(err)),
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-input px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                >
                  <span
                    className={cn('size-2 rounded-full', CHART_BG[friendColor(f.id)])}
                    aria-hidden
                  />
                  <Plus className="size-3" aria-hidden />
                  {f.displayName}
                </button>
              ))}
            </div>
          )
        )}
        <div className="mt-3">
          <AddPersonInput
            onFriend={addFriendMember}
            onInvite={inviteByEmail}
            onName={(name) =>
              withBusy(async () => {
                await onAddMember({ name })
              })
            }
          />
        </div>
      </div>

      {/* Share trip */}
      <div className="mt-4 rounded-lg border border-border bg-card p-4">
        <h3 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Share this trip
        </h3>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void run(() => mint())}
            className="gap-1"
          >
            <Ticket className="size-3.5" aria-hidden />
            Create invite code
          </Button>
          {invite && (
            <>
              <input
                readOnly
                value={invite.code}
                onFocus={(e) => e.target.select()}
                aria-label="Invite code"
                className="w-full max-w-[16rem] rounded-md border border-border bg-muted/60 px-3 py-1.5 font-mono text-xs text-foreground outline-none"
              />
              <Button variant="ghost" size="sm" onClick={copyInvite} className="gap-1">
                <Copy className="size-3.5" aria-hidden />
                {copied ? 'Copied' : 'Copy'}
              </Button>
              {invite.forEmail && (
                <a
                  href={inviteMailto(invite.forEmail, data.name, invite.code)}
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'sm' }),
                    'gap-1',
                  )}
                >
                  <Mail className="size-3.5" aria-hidden />
                  Email invite
                </a>
              )}
            </>
          )}
        </div>
        {invite && (
          <p className="mt-2 text-xs text-muted-foreground">
            {invite.forName
              ? `Anyone who redeems this code becomes ${invite.forName}, history included.`
              : 'Anyone who redeems this code joins as a new member.'}{' '}
            Expires in {INVITE_EXPIRY_DAYS} days.
          </p>
        )}
      </div>

      <div className="mt-4 flex justify-end">
        <Button variant="ghost" size="sm" onClick={onClose} className="gap-1">
          <X className="size-4" aria-hidden />
          Close
        </Button>
      </div>
    </div>
  )
}

function MemberBadge({ person, isYou }: { person: Person; isYou: boolean }) {
  const label = isYou ? 'you' : person.userId ? 'linked' : 'no account'
  return (
    <span
      className={cn(
        'shrink-0 rounded-full px-2 py-0.5 text-[11px]',
        isYou
          ? 'bg-primary/10 text-foreground'
          : 'bg-secondary text-secondary-foreground',
      )}
    >
      {label}
    </span>
  )
}
