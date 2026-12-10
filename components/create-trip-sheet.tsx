'use client'

import { useState } from 'react'
import { ArrowLeft, Check, Copy, Mail, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api, ApiError, errorMessage } from '@/lib/api'
import { copyText, INVITE_EXPIRY_DAYS, inviteUrl } from '@/lib/invites'
import { useFriends } from '@/lib/friends-store'
import { CURRENCIES } from '@/lib/trips-data'
import { useTrips } from '@/lib/trips-store'
import { Button } from '@/components/ui/button'
import { useErrorToast } from '@/components/ui/toast'
import { CONTROL_CLASS, Field, TextInput } from '@/components/ui/field'
import { CHART_BG, friendColor } from '@/components/person-avatar'
import { TogglePill } from '@/components/ui/toggle-pill'
import { submitKeys } from '@/components/money-input'
import {
  AddPersonInput,
  inviteMemberName,
} from '@/components/add-person-input'

/** A person on the trip who has no account: a plain name, or an email invite. */
type OtherMember = { name: string; inviteEmail?: string }

type InviteStep = {
  tripId: string
  tripName: string
  /** `code` is null when minting failed; the trip itself already exists. */
  invites: { email: string; code: string | null }[]
}

export function CreateTripSheet({
  onCreated,
  onCancel,
}: {
  onCreated: (tripId: string) => void
  onCancel: () => void
}) {
  const { createTrip } = useTrips()
  const { friends } = useFriends()
  const today = new Date().toISOString().slice(0, 10)

  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(today)
  const [currencyCode, setCurrencyCode] = useState('USD')
  const [budget, setBudget] = useState('')
  const [friendIds, setFriendIds] = useState<string[]>([])
  const [others, setOthers] = useState<OtherMember[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [inviteStep, setInviteStep] = useState<InviteStep | null>(null)

  function toggleFriend(id: string) {
    setFriendIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  function addOther(entry: OtherMember) {
    if (others.some((o) => o.name.toLowerCase() === entry.name.toLowerCase())) {
      throw new Error(`${entry.name} is already on the list`)
    }
    setOthers((prev) => [...prev, entry])
  }

  async function create() {
    if (saving) return
    const trimmedName = name.trim()
    if (!trimmedName) {
      setFields({ name: 'Name is required' })
      return
    }
    setSaving(true)
    setError(null)
    setFields({})
    try {
      const parsedBudget = Number.parseFloat(budget)
      const trip = await createTrip({
        name: trimmedName,
        location: location.trim() || undefined,
        startDate,
        // The form never submits a range that ends before it starts.
        endDate: endDate < startDate ? startDate : endDate,
        currencyCode,
        budget:
          Number.isFinite(parsedBudget) && parsedBudget > 0
            ? Math.round(parsedBudget * 100) / 100
            : undefined,
        memberUserIds: friendIds.length > 0 ? friendIds : undefined,
        ghostMembers:
          others.length > 0 ? others.map((o) => ({ name: o.name })) : undefined,
      })
      const invited = others.filter(
        (o): o is OtherMember & { inviteEmail: string } => o.inviteEmail !== undefined,
      )
      if (invited.length === 0) {
        onCreated(trip.id)
        return
      }
      // The trip exists now; a failed code mint must not re-run creation. The
      // invite screen shows a null code as "couldn't create a link" rather than
      // losing the address, so the member can still be invited by hand.
      const invites = await Promise.all(
        invited.map(async ({ name, inviteEmail: email }) => {
          const member = trip.people.find((p) => !p.userId && p.name === name)
          try {
            if (!member) throw new Error('member missing from created trip')
            const minted = await api.createInvite(trip.id, {
              claimMemberId: member.id,
              expiresInDays: INVITE_EXPIRY_DAYS,
              email,
            })
            return { email, code: minted.code }
          } catch {
            return { email, code: null }
          }
        }),
      )
      setInviteStep({ tripId: trip.id, tripName: trip.name, invites })
    } catch (err) {
      if (err instanceof ApiError && err.fields) setFields(err.fields)
      else setError(errorMessage(err))
      setSaving(false)
    }
  }

  if (inviteStep) {
    return (
      <InviteStepScreen step={inviteStep} onDone={() => onCreated(inviteStep.tripId)} />
    )
  }

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3 sm:px-6">
          <button
            onClick={onCancel}
            aria-label="Back to dashboard"
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </button>
          <h1 className="text-lg font-semibold text-foreground">New trip</h1>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-5 rounded-lg border border-border bg-card p-4 sm:p-5">
          <Field label="Trip name" error={fields.name}>
            <TextInput
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={submitKeys(create, onCancel)}
              placeholder="Amalfi Coast"
              aria-label="Trip name"
            />
          </Field>

          <Field label="Location" error={fields.location}>
            <TextInput
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Positano, Italy"
              aria-label="Location"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Starts" error={fields.startDate}>
              <TextInput
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Start date"
              />
            </Field>
            <Field label="Ends" error={fields.endDate}>
              <TextInput
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="End date"
              />
            </Field>
            <Field label="Currency" error={fields.currencyCode}>
              <select
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value)}
                aria-label="Currency"
                className={CONTROL_CLASS}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.symbol}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Budget (optional)" error={fields.budget}>
            <TextInput
              inputMode="decimal"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="0.00"
              aria-label="Budget"
            />
          </Field>

          <Field
            as="div"
            label="People on this trip"
            error={fields.memberUserIds ?? fields.ghostMembers}
          >
            {(friends.length > 0 || others.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {friends.map((f) => {
                  const on = friendIds.includes(f.id)
                  return (
                    <TogglePill
                      key={f.id}
                      pressed={on}
                      onClick={() => toggleFriend(f.id)}
                    >
                      <span
                        className={cn(
                          'size-2 rounded-full',
                          CHART_BG[friendColor(f.id)],
                          !on && 'opacity-30',
                        )}
                        aria-hidden
                      />
                      {f.displayName}
                    </TogglePill>
                  )
                })}
                {others.map((o) => (
                  <span
                    key={o.name}
                    className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
                  >
                    {o.inviteEmail && (
                      <Mail className="size-3 text-muted-foreground" aria-hidden />
                    )}
                    {o.inviteEmail ?? o.name}
                    <button
                      type="button"
                      onClick={() =>
                        setOthers((prev) => prev.filter((x) => x.name !== o.name))
                      }
                      aria-label={`Remove ${o.inviteEmail ?? o.name}`}
                      className="text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <X className="size-3" aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <AddPersonInput
              onFriend={(f) =>
                setFriendIds((prev) => (prev.includes(f.id) ? prev : [...prev, f.id]))
              }
              onInvite={(email) => {
                if (others.some((o) => o.inviteEmail === email)) {
                  throw new Error(`${email} is already on the list`)
                }
                addOther({
                  name: inviteMemberName(email, [
                    ...others.map((o) => o.name),
                    ...friends.map((f) => f.displayName),
                  ]),
                  inviteEmail: email,
                })
              }}
              onName={(n) => addOther({ name: n })}
            />
          </Field>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button variant="ghost" size="sm" onClick={onCancel} className="gap-1">
              <X className="size-4" aria-hidden />
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={create}
              disabled={saving || name.trim() === ''}
              className="gap-1"
            >
              <Check className="size-4" aria-hidden />
              {saving ? 'Creating…' : 'Create trip'}
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}

function InviteStepScreen({
  step,
  onDone,
}: {
  step: InviteStep
  onDone: () => void
}) {
  const toastError = useErrorToast()
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null)
  const [resent, setResent] = useState<ReadonlySet<string>>(new Set())

  function copy(email: string, code: string) {
    void copyText(inviteUrl(code)).then((ok) => ok && setCopiedEmail(email))
  }

  function resend(email: string, code: string) {
    api
      .resendInvite(step.tripId, code)
      .then(() => setResent((prev) => new Set(prev).add(email)))
      .catch(toastError)
  }

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3 sm:px-6">
          <h1 className="text-lg font-semibold text-foreground">Invites sent</h1>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
        <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
          <p className="text-sm text-foreground">
            <span className="font-medium">{step.tripName}</span> is ready, and
            everyone below has been emailed a link to claim their spot — expense
            history included. Links expire in {INVITE_EXPIRY_DAYS} days.
          </p>

          <div className="mt-4 flex flex-col gap-4">
            {step.invites.map((inv) => (
              <div key={inv.email}>
                <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  {inv.email}
                  {inv.code !== null && (
                    <span className="inline-flex items-center gap-0.5 font-normal text-muted-foreground">
                      <Check className="size-3" aria-hidden />
                      emailed
                    </span>
                  )}
                </p>
                {inv.code === null ? (
                  <p className="mt-1 text-xs text-destructive">
                    Couldn&apos;t create an invite link — invite them later from
                    the trip&apos;s People sheet.
                  </p>
                ) : (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <input
                      readOnly
                      value={inviteUrl(inv.code)}
                      onFocus={(e) => e.target.select()}
                      aria-label={`Invite link for ${inv.email}`}
                      className="w-full max-w-md rounded-md border border-border bg-muted/60 px-3 py-1.5 font-mono text-xs text-foreground outline-none"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copy(inv.email, inv.code!)}
                      className="gap-1"
                    >
                      <Copy className="size-3.5" aria-hidden />
                      {copiedEmail === inv.email ? 'Copied' : 'Copy'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={resent.has(inv.email)}
                      onClick={() => resend(inv.email, inv.code!)}
                      className="gap-1"
                    >
                      <Mail className="size-3.5" aria-hidden />
                      {resent.has(inv.email) ? 'Sent again' : 'Resend email'}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mt-5 flex justify-end border-t border-border pt-4">
            <Button size="sm" onClick={onDone} className="gap-1">
              <Check className="size-4" aria-hidden />
              Go to trip
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
