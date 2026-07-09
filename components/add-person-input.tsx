'use client'

import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { api, ApiError, errorMessage, type Friend } from '@/lib/api'
import { useFriends } from '@/lib/friends-store'
import { Button } from '@/components/ui/button'
import { submitKeys } from '@/components/money-input'

const INPUT_CLASS =
  'w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring'

/** Max member name length accepted by the backend. */
const MAX_NAME_LENGTH = 100

/**
 * Placeholder member name for someone invited by email: the local part,
 * unless that would collide with a name already in use.
 */
export function inviteMemberName(email: string, takenNames: string[]): string {
  const taken = new Set(takenNames.map((n) => n.toLowerCase()))
  const localPart = email.slice(0, email.indexOf('@'))
  const name = taken.has(localPart.toLowerCase()) ? email : localPart
  return name.slice(0, MAX_NAME_LENGTH)
}

/**
 * Google-Docs-style "add people" box. One input resolves three ways:
 * an email of a registered account links them (befriending first if needed),
 * an unknown email becomes an invite, and anything else is a plain name.
 */
export function AddPersonInput({
  onFriend,
  onInvite,
  onName,
}: {
  /** Registered account: select or add them as a linked member. */
  onFriend: (friend: Friend) => void | Promise<void>
  /** Email with no account behind it: track them and invite by code. */
  onInvite: (email: string) => void | Promise<void>
  /** Plain name, no email given. */
  onName: (name: string) => void | Promise<void>
}) {
  const { friends, addFriend } = useFriends()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function add() {
    const trimmed = value.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError(null)
    try {
      if (trimmed.includes('@')) {
        const email = trimmed.toLowerCase()
        const existing = friends.find((f) => f.email.toLowerCase() === email)
        if (existing) {
          await onFriend(existing)
        } else {
          const { registered } = await api.lookupFriend(email)
          if (registered) await onFriend(await addFriend(email))
          else await onInvite(email)
        }
      } else {
        await onName(trimmed)
      }
      setValue('')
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

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={submitKeys(add, () => setValue(''))}
          placeholder="Email or name"
          aria-label="Email or name"
          className={INPUT_CLASS}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={add}
          disabled={busy || value.trim() === ''}
          className="h-auto gap-1"
        >
          <UserPlus className="size-3.5" aria-hidden />
          Add
        </Button>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        Emails with an account are linked right away; anyone else gets an
        invite they can redeem later.
      </p>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  )
}

/** mailto: link that opens the sender's mail app with the invite prefilled. */
export function inviteMailto(email: string, tripName: string, code: string): string {
  const subject = `Join "${tripName}" on Splitsheet`
  const body =
    `Hi! I'm tracking our trip "${tripName}" on Splitsheet and added you.\n\n` +
    `Sign up at ${window.location.origin}, then use "Join with code" with this invite code:\n\n` +
    `${code}\n\n` +
    `Your share of the expenses is already waiting for you.`
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
