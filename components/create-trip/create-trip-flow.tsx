'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowLeft, ArrowRight, Check, Copy, Mail, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api, ApiError, errorMessage } from '@/lib/api'
import { useCurrentUser } from '@/lib/auth-store'
import { copyText, INVITE_EXPIRY_DAYS, inviteUrl } from '@/lib/invites'
import { useFriends } from '@/lib/friends-store'
import { tripPath } from '@/lib/routes'
import { COVER_GRADIENTS, CURRENCIES, formatTripLength, nextCover } from '@/lib/trips-data'
import { useTrips } from '@/lib/trips-store'
import { withSyncViewTransition, withViewTransition } from '@/lib/view-transition'
import { Button } from '@/components/ui/button'
import { useErrorToast } from '@/components/ui/toast'
import { CONTROL_BASE, CONTROL_CLASS, Field, TextInput } from '@/components/ui/field'
import { CHART_BG, friendColor } from '@/components/person-avatar'
import { TogglePill } from '@/components/ui/toggle-pill'
import { submitKeys } from '@/components/money-input'
import { RowDeleteButton } from '@/components/ledger'
import { AddPersonInput, inviteMemberName } from '@/components/add-person-input'

/** A person on the trip who has no account: a plain name, or an email invite. */
type OtherMember = { name: string; inviteEmail?: string }

type InviteStep = {
  tripId: string
  tripName: string
  /** `code` is null when minting failed; the trip itself already exists. */
  invites: { email: string; code: string | null }[]
}

type Step = 'details' | 'people'

/** Fields that live on the details step, so a server error there sends the user back to it. */
const DETAILS_FIELDS = ['name', 'location', 'startDate', 'endDate', 'currencyCode', 'budget']

/** Row-header column, like a spreadsheet's numbered rows. */
const NUM = 'w-5 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground'

/**
 * The view-transition name of the panel the flow sits in. The dashboard's New
 * trip button borrows it to grow into the dialog, and the panel trades it for
 * `main-sheet` on create so it morphs into the new trip's sheet.
 */
export const CREATE_PANEL_VT = 'new-trip'

/**
 * Creating a trip, in two short steps (details, then people and cover) and,
 * when anyone was invited by email, a third that hands out their links. The
 * frame around it (a dialog over the dashboard, or a card on /trips/new) is the
 * caller's; `panelRef` is that frame, which morphs into the trip on create.
 */
export function CreateTripFlow({
  panelRef,
  onCreated,
  onCancel,
  dismissRef,
}: {
  panelRef: React.RefObject<HTMLElement | null>
  /** Navigate to the new trip. Runs inside a View Transition. */
  onCreated: (tripId: string) => void
  onCancel: () => void
  /** Set to what Escape should do now: cancel, or once the trip exists, open it. */
  dismissRef?: React.RefObject<(() => void) | null>
}) {
  const { createTrip, summaries } = useTrips()
  const { friends } = useFriends()
  const user = useCurrentUser()
  const today = new Date().toISOString().slice(0, 10)

  const [step, setStep] = useState<Step>('details')
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(today)
  const [currencyCode, setCurrencyCode] = useState('USD')
  const [budget, setBudget] = useState('')
  // The default the store would pick anyway, so leaving it alone changes nothing.
  const [cover, setCover] = useState(() => nextCover(summaries.length))
  const [friendIds, setFriendIds] = useState<string[]>([])
  const [others, setOthers] = useState<OtherMember[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [inviteStep, setInviteStep] = useState<InviteStep | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  const trimmedName = name.trim()
  const dateError = !startDate
    ? { startDate: 'Pick a start date' }
    : !endDate
      ? { endDate: 'Pick an end date' }
      : endDate < startDate
        ? { endDate: 'Ends before it starts' }
        : null
  const detailsValid = trimmedName !== '' && dateError === null

  const parsedBudget = Number.parseFloat(budget)
  const budgetAmount =
    Number.isFinite(parsedBudget) && parsedBudget > 0
      ? Math.round(parsedBudget * 100) / 100
      : undefined
  const symbol = CURRENCIES.find((c) => c.code === currencyCode)?.symbol ?? ''
  const selectedFriends = friendIds
    .map((id) => friends.find((f) => f.id === id))
    .filter((f) => f !== undefined)
  const suggestions = friends.filter((f) => !friendIds.includes(f.id))

  /** Opens the new trip, the panel morphing into its sheet on the way. */
  function openTrip(tripId: string) {
    const panel = panelRef.current
    if (panel) panel.style.viewTransitionName = 'main-sheet'
    withViewTransition(tripPath(tripId), () => onCreated(tripId), 'create')
  }

  const dismiss = inviteStep ? () => openTrip(inviteStep.tripId) : onCancel
  useEffect(() => {
    if (dismissRef) dismissRef.current = dismiss
  })

  // Each step starts on its first field. Also covers opening in a dialog, where
  // showModal() would otherwise focus the first button it finds; this passive
  // effect runs after the dialog's layout effect has shown it.
  useEffect(() => {
    bodyRef.current?.querySelector<HTMLElement>('input, select')?.focus()
  }, [step])

  /** Switches step with the panel resizing between them rather than jumping. */
  function goTo(next: Step) {
    withSyncViewTransition({
      update: () => flushSync(() => setStep(next)),
      kind: 'create-step',
    })
  }

  function next() {
    if (!trimmedName) {
      setFields({ name: 'Name your trip' })
      nameRef.current?.focus()
      return
    }
    if (dateError) return
    setFields({})
    goTo('people')
  }

  /** Enter moves on, Escape cancels. Built per key press: `next` reads a ref. */
  function onFieldKey(e: React.KeyboardEvent<HTMLInputElement>) {
    submitKeys(next, onCancel)(e)
  }

  function addFriend(id: string) {
    setFriendIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
  }

  function addOther(entry: OtherMember) {
    if (others.some((o) => o.name.toLowerCase() === entry.name.toLowerCase())) {
      throw new Error(`${entry.name} is already on the list`)
    }
    setOthers((prev) => [...prev, entry])
  }

  function changeStart(value: string) {
    setStartDate(value)
    // Moving the start past the end drags the end along, rather than leaving
    // an error behind for something the user didn't touch.
    if (value && endDate && endDate < value) setEndDate(value)
  }

  async function create() {
    if (saving || !detailsValid) return
    setSaving(true)
    setError(null)
    setFields({})
    try {
      const trip = await createTrip({
        name: trimmedName,
        location: location.trim() || undefined,
        startDate,
        endDate,
        currencyCode,
        budget: budgetAmount,
        cover,
        memberUserIds: friendIds.length > 0 ? friendIds : undefined,
        ghostMembers: others.length > 0 ? others.map((o) => ({ name: o.name })) : undefined,
      })
      const invited = others.filter(
        (o): o is OtherMember & { inviteEmail: string } => o.inviteEmail !== undefined,
      )
      if (invited.length === 0) {
        openTrip(trip.id)
        return
      }
      // The trip exists now; a failed code mint must not re-run creation. The
      // invite step shows a null code as "couldn't create a link" rather than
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
      withSyncViewTransition({
        update: () =>
          flushSync(() => setInviteStep({ tripId: trip.id, tripName: trip.name, invites })),
        kind: 'create-step',
      })
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        setFields(err.fields)
        if (Object.keys(err.fields).some((k) => DETAILS_FIELDS.includes(k))) goTo('details')
      } else setError(errorMessage(err))
      setSaving(false)
    }
  }

  if (inviteStep) {
    return <InvitesSent step={inviteStep} cover={cover} onDone={() => openTrip(inviteStep.tripId)} />
  }

  const peopleCount = 1 + friendIds.length + others.length

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The cover, as a band across the top: picking one on step 2 recolours it. */}
      <div className={cn('h-1.5 shrink-0', cover)} aria-hidden />

      <header className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0">
          <h2 id="create-trip-title" className="text-lg font-semibold tracking-tight text-foreground">
            New trip
          </h2>
          <StepTabs
            step={step}
            canAdvance={detailsValid}
            onDetails={() => step !== 'details' && goTo('details')}
            onPeople={() => step !== 'people' && next()}
          />
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close"
          className="-mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" aria-hidden />
        </button>
      </header>

      <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto border-t border-border px-5 py-4">
        {step === 'details' ? (
          <div className="flex flex-col gap-4">
            <Field label="Trip name" error={fields.name}>
              <TextInput
                ref={nameRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={onFieldKey}
                placeholder="Amalfi Coast"
                aria-label="Trip name"
              />
            </Field>
            <Field label="Location" error={fields.location}>
              <TextInput
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                onKeyDown={onFieldKey}
                placeholder="Positano, Italy"
                aria-label="Location"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Starts" error={fields.startDate ?? dateError?.startDate}>
                <TextInput
                  type="date"
                  value={startDate}
                  onChange={(e) => changeStart(e.target.value)}
                  aria-label="Start date"
                />
              </Field>
              <Field
                label="Ends"
                error={fields.endDate ?? dateError?.endDate}
                hint={
                  dateError ? undefined : (
                    <span className="font-mono">{formatTripLength(startDate, endDate)}</span>
                  )
                }
              >
                <TextInput
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  aria-label="End date"
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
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
              <Field label="Budget (optional)" error={fields.budget}>
                <span
                  className={cn(
                    CONTROL_BASE,
                    'flex w-full items-center gap-1.5 px-3 py-1.5 focus-within:border-ring',
                  )}
                >
                  <span className="font-mono text-muted-foreground" aria-hidden>
                    {symbol}
                  </span>
                  <input
                    inputMode="decimal"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    onKeyDown={onFieldKey}
                    placeholder="0.00"
                    aria-label="Budget"
                    className="w-full min-w-0 bg-transparent font-mono tabular-nums text-foreground outline-none placeholder:text-muted-foreground"
                  />
                </span>
              </Field>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <Field as="div" label="Cover">
              <div className="grid grid-cols-6 gap-2" role="group" aria-label="Cover">
                {COVER_GRADIENTS.map((gradient, i) => (
                  <button
                    key={gradient}
                    type="button"
                    onClick={() => setCover(gradient)}
                    aria-pressed={cover === gradient}
                    aria-label={`Cover ${i + 1}`}
                    className={cn(
                      'h-9 rounded-md transition-shadow',
                      gradient,
                      cover === gradient
                        ? 'ring-2 ring-ring ring-offset-2 ring-offset-card'
                        : 'hover:ring-2 hover:ring-border hover:ring-offset-2 hover:ring-offset-card',
                    )}
                  />
                ))}
              </div>
            </Field>

            <Field
              as="div"
              label={`People · ${peopleCount}`}
              error={fields.memberUserIds ?? fields.ghostMembers}
            >
              <div
                role="list"
                aria-label="People on this trip"
                className="divide-y divide-border overflow-hidden rounded-lg border border-border"
              >
                <PersonRow n={1} dot="bg-chart-1" name={`${user.displayName} (you)`} role="Owner" />
                {selectedFriends.map((f, i) => (
                  <PersonRow
                    key={f.id}
                    n={2 + i}
                    dot={CHART_BG[friendColor(f.id)]}
                    name={f.displayName}
                    role="Friend"
                    onRemove={() => setFriendIds((prev) => prev.filter((x) => x !== f.id))}
                  />
                ))}
                {others.map((o, i) => (
                  <PersonRow
                    key={o.name}
                    n={2 + selectedFriends.length + i}
                    mail={o.inviteEmail !== undefined}
                    name={o.inviteEmail ?? o.name}
                    role={o.inviteEmail ? 'Email invite' : 'Name only'}
                    onRemove={() => setOthers((prev) => prev.filter((x) => x.name !== o.name))}
                  />
                ))}
              </div>
              <AddPersonInput
                onFriend={(f) => addFriend(f.id)}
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
              {suggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-0.5 text-xs text-muted-foreground">Friends:</span>
                  {suggestions.map((f) => (
                    <TogglePill key={f.id} pressed={false} onClick={() => addFriend(f.id)}>
                      <span
                        className={cn('size-2 rounded-full', CHART_BG[friendColor(f.id)])}
                        aria-hidden
                      />
                      {f.displayName}
                    </TogglePill>
                  ))}
                </div>
              )}
            </Field>
          </div>
        )}
      </div>

      <footer className="flex shrink-0 items-center gap-2 border-t border-border bg-muted/60 px-5 py-3">
        {error && (
          <p role="alert" className="mr-auto min-w-0 text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="ml-auto flex gap-2">
          {step === 'details' ? (
            <>
              <Button variant="ghost" onClick={onCancel} className="h-9 px-3.5">
                Cancel
              </Button>
              <Button onClick={next} disabled={dateError !== null} className="h-9 gap-1.5 px-3.5">
                Next
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => goTo('details')} className="h-9 gap-1.5 px-3.5">
                <ArrowLeft className="size-4" aria-hidden />
                Back
              </Button>
              <Button onClick={create} disabled={saving || !detailsValid} className="h-9 gap-1.5 px-3.5">
                <Check className="size-4" aria-hidden />
                {saving ? 'Creating…' : 'Create trip'}
              </Button>
            </>
          )}
        </div>
      </footer>
    </div>
  )
}

/** The step strip under the title: spreadsheet-style numbered tabs. */
function StepTabs({
  step,
  canAdvance,
  onDetails,
  onPeople,
}: {
  step: Step
  canAdvance: boolean
  onDetails: () => void
  onPeople: () => void
}) {
  const tab = (n: number, label: string, active: boolean, onClick: () => void, disabled = false) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-current={active ? 'step' : undefined}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium transition-colors',
        active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground',
      )}
    >
      <span
        className={cn(
          'flex size-4.5 items-center justify-center rounded font-mono text-[10px] tabular-nums transition-colors',
          active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
        )}
      >
        {n}
      </span>
      {label}
    </button>
  )
  return (
    <nav aria-label="Steps" className="-ml-1.5 mt-1 flex items-center gap-1">
      {tab(1, 'Details', step === 'details', onDetails)}
      <span className="h-px w-4 bg-border" aria-hidden />
      {tab(2, 'People & cover', step === 'people', onPeople, step === 'details' && !canAdvance)}
    </nav>
  )
}

/** One person on the new trip. */
function PersonRow({
  n,
  dot,
  mail = false,
  name,
  role,
  onRemove,
}: {
  n: number
  /** Avatar colour class; omitted for people with no account yet. */
  dot?: string
  /** A mail glyph instead of a dot, for email invites. */
  mail?: boolean
  name: string
  role: string
  onRemove?: () => void
}) {
  return (
    <div role="listitem" className="group flex min-h-10 items-center gap-3 bg-card px-3 py-1.5">
      <span className={NUM}>{n}</span>
      <span className="flex min-w-0 flex-1 items-center gap-2 text-sm text-foreground">
        {mail ? (
          <Mail className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        ) : (
          <span
            className={cn('size-2.5 shrink-0 rounded-full', dot ?? 'bg-muted-foreground/40')}
            aria-hidden
          />
        )}
        <span className="truncate">{name}</span>
      </span>
      <span className="shrink-0 text-xs text-muted-foreground">{role}</span>
      <span className="flex w-8 shrink-0 justify-end">
        {onRemove && <RowDeleteButton label={`Remove ${name}`} onClick={onRemove} />}
      </span>
    </div>
  )
}

/** The trip exists; hand out the links of everyone invited by email. */
function InvitesSent({
  step,
  cover,
  onDone,
}: {
  step: InviteStep
  cover: string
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
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cn('h-1.5 shrink-0', cover)} aria-hidden />
      <header className="shrink-0 px-5 pb-3 pt-4">
        <h2 id="create-trip-title" className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
          <span className="flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-3.5" aria-hidden />
          </span>
          <span className="min-w-0 truncate">{step.tripName} is ready</span>
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Everyone below has been emailed a link to claim their spot, expense history
          included. Links expire in {INVITE_EXPIRY_DAYS} days.
        </p>
      </header>

      <ul
        aria-label="Invites"
        className="min-h-0 flex-1 divide-y divide-border overflow-y-auto border-t border-border"
      >
        {step.invites.map((inv, i) => (
          <li key={inv.email} className="flex gap-3 px-5 py-3">
            <span className={cn(NUM, 'pt-0.5')}>{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <span className="truncate">{inv.email}</span>
                {inv.code !== null && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-normal text-muted-foreground">
                    <Check className="size-3" aria-hidden />
                    emailed
                  </span>
                )}
              </p>
              {inv.code === null ? (
                <p className="mt-1 text-xs text-destructive">
                  Couldn&apos;t create an invite link. Invite them later from the
                  trip&apos;s People sheet.
                </p>
              ) : (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <input
                    readOnly
                    value={inviteUrl(inv.code)}
                    onFocus={(e) => e.target.select()}
                    aria-label={`Invite link for ${inv.email}`}
                    className="min-w-0 flex-1 basis-48 rounded-md border border-border bg-muted/60 px-3 py-1.5 font-mono text-xs text-foreground outline-none"
                  />
                  <Button variant="ghost" size="sm" onClick={() => copy(inv.email, inv.code!)} className="gap-1">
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
                    {resent.has(inv.email) ? 'Sent again' : 'Resend'}
                  </Button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      <footer className="flex shrink-0 justify-end border-t border-border bg-muted/60 px-5 py-3">
        <Button onClick={onDone} className="h-9 gap-1.5 px-3.5" autoFocus>
          Go to trip
          <ArrowRight className="size-4" aria-hidden />
        </Button>
      </footer>
    </div>
  )
}
