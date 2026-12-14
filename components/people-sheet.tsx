'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Link, Mail, Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  api,
  type ActiveInvite,
  type Friend,
  type GrantableRole,
  type InviteCode,
} from '@/lib/api'
import { copyText, expiryLabel, INVITE_EXPIRY_DAYS, inviteUrl } from '@/lib/invites'
import { useCurrentUser } from '@/lib/auth-store'
import { useFriends } from '@/lib/friends-store'
import type { Person, TripData } from '@/lib/expense-data'
import { ROLE_LABEL } from '@/lib/permissions'
import { useCan } from '@/lib/trip-role'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CONTROL_BASE } from '@/components/ui/field'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { useErrorToast, useToast } from '@/components/ui/toast'
import { LedgerCard, RowDeleteButton, SheetHeader, Stat } from '@/components/ledger'
import { CHART_BG, friendColor, PersonAvatar } from '@/components/person-avatar'
import { AddPersonInput, inviteMemberName } from '@/components/add-person-input'

export function PeopleSheet({
  tripId,
  data,
  onAddMember,
  onRemoveMember,
  onSetRole,
  onClose,
}: {
  tripId: string
  data: TripData
  onAddMember: (member: { name: string } | { userId: string }) => Promise<Person>
  onRemoveMember: (memberId: string) => Promise<void>
  onSetRole: (memberId: string, role: GrantableRole) => Promise<void>
  onClose: () => void
}) {
  const user = useCurrentUser()
  const { friends, loaded: friendsLoaded } = useFriends()
  const confirm = useConfirm()
  const toastError = useErrorToast()
  const toast = useToast()
  const canEdit = useCan('edit')
  const canManage = useCan('manage')

  const [busy, setBusy] = useState(false)
  // The plain join link just created in the share card. Claim links live on
  // their member's row instead.
  const [invite, setInvite] = useState<InviteCode | null>(null)
  const [copied, setCopied] = useState(false)
  // Plain links default to view-only, so a link that leaks can't edit.
  const [linkRole, setLinkRole] = useState<GrantableRole>('viewer')
  const [activeInvites, setActiveInvites] = useState<ActiveInvite[] | null>(null)
  // Member whose claim link was just copied, or (clipboard unavailable) whose
  // link is shown on the row for copying by hand.
  const [rowLink, setRowLink] = useState<{ memberId: string; copied: boolean } | null>(null)

  const loadSeq = useRef(0)
  const loadInvites = useCallback(() => {
    if (!canManage) return
    // Loads overlap (a ghost added, then its link minted); only the newest lands.
    const seq = ++loadSeq.current
    api
      .listInvites(tripId)
      .then((res) => {
        if (seq === loadSeq.current) setActiveInvites(res.items)
      })
      .catch(toastError)
  }, [canManage, tripId, toastError])

  // Claiming or removing a ghost revokes its link on the server, and either
  // can arrive from someone else over realtime: reload when the ghosts change.
  const ghostKey = data.people
    .filter((p) => !p.userId)
    .map((p) => p.id)
    .join(',')
  useEffect(loadInvites, [loadInvites, ghostKey])

  const claimInvites = useMemo(
    () =>
      new Map(
        (activeInvites ?? [])
          .filter((i) => i.claimMemberId)
          .map((i) => [i.claimMemberId!, i]),
      ),
    [activeInvites],
  )

  const addableFriends = friends.filter(
    (f) => !data.people.some((p) => p.userId === f.id),
  )

  /** Row-button actions: failures surface as toasts. */
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch (err) {
      toastError(err)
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

  /** A plain join link, shown and copied in the share card. */
  async function mintLink() {
    const minted = await api.createInvite(tripId, {
      expiresInDays: INVITE_EXPIRY_DAYS,
      role: linkRole,
    })
    setInvite(minted)
    loadInvites()
    // If the clipboard is unavailable (non-secure context), the link stays
    // visible below.
    setCopied(await copyText(inviteUrl(minted.code)))
  }

  /**
   * A link for `member` to claim their spot. Emailed when there's an address;
   * otherwise copied for the owner to pass on. A claim link keeps the server's
   * editor default: it stands in for someone already splitting the trip.
   */
  async function mintClaim(member: Person, email?: string) {
    const minted = await api.createInvite(tripId, {
      expiresInDays: INVITE_EXPIRY_DAYS,
      claimMemberId: member.id,
      ...(email ? { email } : {}),
    })
    loadInvites()
    if (minted.email) toast(`Invite emailed to ${minted.email}`)
    else await copyClaimLink(member, minted.code)
  }

  async function copyClaimLink(member: Person, code: string) {
    const ok = await copyText(inviteUrl(code))
    setRowLink({ memberId: member.id, copied: ok })
    if (ok) toast(`Link copied — whoever opens it becomes ${member.name}`)
  }

  function resend(code: string, email: string) {
    return run(async () => {
      await api.resendInvite(tripId, code)
      toast(`Invite sent again to ${email}`)
    })
  }

  async function revoke(link: ActiveInvite) {
    const ok = await confirm({
      title: 'Revoke this invite link?',
      description: 'Anyone who opens it from now on gets “not found”. People who already joined stay.',
      confirmLabel: 'Revoke',
      destructive: true,
    })
    if (!ok) return
    await run(async () => {
      await api.revokeInvite(tripId, link.code)
      if (invite?.code === link.code) setInvite(null)
      if (link.claimMemberId && rowLink?.memberId === link.claimMemberId) setRowLink(null)
      setActiveInvites((prev) => prev?.filter((i) => i.code !== link.code) ?? prev)
    })
  }

  function addFriendMember(friend: Friend) {
    if (!canManage) {
      // Pulling an account in grants access, which is the owner's call.
      throw new Error('Only the trip owner can add people with an account. Add a name instead.')
    }
    if (data.people.some((p) => p.userId === friend.id)) {
      throw new Error(`${friend.displayName} is already on this trip`)
    }
    return withBusy(async () => {
      await onAddMember({ userId: friend.id })
    })
  }

  /** Adds a no-account member for `email` and, for the owner, mints their claim link. */
  function inviteByEmail(email: string) {
    return withBusy(async () => {
      const member = await onAddMember({
        name: inviteMemberName(
          email,
          data.people.map((p) => p.name),
        ),
      })
      if (canManage) await mintClaim(member, email)
    })
  }

  function copyInvite() {
    if (!invite) return
    void copyText(inviteUrl(invite.code)).then((ok) => ok && setCopied(true))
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
          const pending = p.userId ? undefined : claimInvites.get(p.id)
          const showLink = pending && rowLink?.memberId === p.id && !rowLink.copied
          return (
            <div
              key={p.id}
              className="border-b border-border px-3 py-2.5 text-sm last:border-b-0 sm:px-4"
            >
              <div className="group flex items-center gap-3">
                <PersonAvatar person={p} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">{p.name}</p>
                  {pending?.email && (
                    <p className="truncate text-xs text-muted-foreground">{pending.email}</p>
                  )}
                </div>
                <MemberBadge person={p} isYou={isYou} invited={!!pending} />
                {p.userId && p.role !== 'owner' && canManage ? (
                  <select
                    aria-label={`Access for ${p.name}`}
                    value={p.role === 'viewer' ? 'viewer' : 'editor'}
                    disabled={busy}
                    onChange={(e) =>
                      void run(() => onSetRole(p.id, e.target.value as GrantableRole))
                    }
                    className={cn(CONTROL_BASE, 'h-8 shrink-0 px-2 text-xs')}
                  >
                    <option value="editor">{ROLE_LABEL.editor}</option>
                    <option value="viewer">{ROLE_LABEL.viewer}</option>
                  </select>
                ) : (
                  p.userId && <Badge>{ROLE_LABEL[p.role ?? 'editor']}</Badge>
                )}
                {pending && canManage && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void copyClaimLink(p, pending.code)}
                      className="gap-1"
                      aria-label={`Copy ${p.name}'s invite link`}
                    >
                      <Copy className="size-3.5" aria-hidden />
                      <span className="hidden sm:inline">
                        {rowLink?.memberId === p.id && rowLink.copied ? 'Copied' : 'Copy link'}
                      </span>
                    </Button>
                    {pending.email && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void resend(pending.code, pending.email!)}
                        className="gap-1"
                        aria-label={`Resend invite to ${pending.email}`}
                      >
                        <Mail className="size-3.5" aria-hidden />
                        <span className="hidden sm:inline">Resend</span>
                      </Button>
                    )}
                  </>
                )}
                {!p.userId && !pending && canManage && activeInvites && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void run(() => mintClaim(p))}
                    className="gap-1"
                    title={`Create a link ${p.name} can open to claim this spot`}
                  >
                    <Link className="size-3.5" aria-hidden />
                    <span className="hidden sm:inline">Invite to claim</span>
                    <span className="sm:hidden">Invite</span>
                  </Button>
                )}
                {!isYou && canManage && p.role !== 'owner' && (
                  <RowDeleteButton
                    label={`Remove ${p.name}`}
                    onClick={async () => {
                      const ok = await confirm({
                        title: `Remove ${p.name} from this trip?`,
                        confirmLabel: 'Remove',
                        destructive: true,
                      })
                      if (ok) void run(() => onRemoveMember(p.id))
                    }}
                  />
                )}
              </div>
              {showLink && (
                <input
                  readOnly
                  autoFocus
                  value={inviteUrl(pending.code)}
                  onFocus={(e) => e.target.select()}
                  aria-label={`Invite link for ${p.name}`}
                  className="mt-2 w-full rounded-md border border-border bg-muted/60 px-3 py-1.5 font-mono text-xs text-foreground outline-none"
                />
              )}
            </div>
          )
        })}
      </LedgerCard>

      {canEdit && (
        <div className="mt-6 rounded-lg border border-border bg-card p-4">
          <h3 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Add people
          </h3>
          {!canManage ? (
            <p className="mt-2 text-xs text-muted-foreground">
              You can add people by name to split with. The trip owner adds people with an account.
            </p>
          ) : !friendsLoaded ? (
            <p className="mt-2 text-xs text-muted-foreground">Loading friends…</p>
          ) : (
            addableFriends.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {addableFriends.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void addFriendMember(f).catch(toastError)}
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
      )}

      {canManage && (
        <div className="mt-4 rounded-lg border border-border bg-card p-4">
          <h3 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Share this trip
          </h3>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              aria-label="Access for people who join with the new link"
              value={linkRole}
              onChange={(e) => setLinkRole(e.target.value as GrantableRole)}
              className={cn(CONTROL_BASE, 'h-8 px-2 text-xs')}
            >
              <option value="viewer">{ROLE_LABEL.viewer}</option>
              <option value="editor">{ROLE_LABEL.editor}</option>
            </select>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void run(mintLink)}
              className="gap-1"
            >
              <Link className="size-3.5" aria-hidden />
              Create invite link
            </Button>
            {invite && (
              <>
                <input
                  readOnly
                  value={inviteUrl(invite.code)}
                  onFocus={(e) => e.target.select()}
                  aria-label="Invite link"
                  className="w-full max-w-md rounded-md border border-border bg-muted/60 px-3 py-1.5 font-mono text-xs text-foreground outline-none"
                />
                <Button variant="ghost" size="sm" onClick={copyInvite} className="gap-1">
                  <Copy className="size-3.5" aria-hidden />
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </>
            )}
          </div>
          {invite && (
            <p className="mt-2 text-xs text-muted-foreground">
              {`Anyone who opens this link joins as a new member (${ROLE_LABEL[invite.role].toLowerCase()}).`}{' '}
              Expires in {INVITE_EXPIRY_DAYS} days.
            </p>
          )}
          {activeInvites && activeInvites.length > 0 && (
            <div className="mt-4">
              <h4 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Active links
              </h4>
              <ul className="mt-2 divide-y divide-border rounded-md border border-border">
                {activeInvites.map((link) => (
                  <li key={link.code} className="flex items-center gap-2 px-3 py-2 text-xs">
                    <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">
                      …{link.code.slice(-6)}
                    </span>
                    {link.claimName && (
                      <span className="truncate text-muted-foreground">for {link.claimName}</span>
                    )}
                    {link.email && (
                      <span className="hidden truncate text-muted-foreground sm:inline">
                        {link.email}
                      </span>
                    )}
                    <Badge>{ROLE_LABEL[link.role]}</Badge>
                    <span className="hidden text-muted-foreground sm:inline">
                      {expiryLabel(link.expiresAt) ?? 'Never expires'}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void revoke(link)}
                      aria-label={`Revoke link ending ${link.code.slice(-6)}`}
                    >
                      Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <Button variant="ghost" size="sm" onClick={onClose} className="gap-1">
          <X className="size-4" aria-hidden />
          Close
        </Button>
      </div>
    </div>
  )
}

function MemberBadge({
  person,
  isYou,
  invited,
}: {
  person: Person
  isYou: boolean
  /** Has a live claim link (only known to the owner). */
  invited: boolean
}) {
  const label = isYou
    ? 'you'
    : person.userId
      ? 'linked'
      : invited
        ? 'invited'
        : 'no account'
  return <Badge highlight={isYou}>{label}</Badge>
}
