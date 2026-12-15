'use client'

import { Panel } from '@/components/home/panel'
import { useState } from 'react'
import { UserPlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { TextInput } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { useErrorToast } from '@/components/ui/toast'
import { submitKeys } from '@/components/money-input'
import { friendColor, PersonAvatar } from '@/components/person-avatar'
import { ApiError, errorMessage } from '@/lib/api'
import { useFriends } from '@/lib/friends-store'

export function FriendsPanel() {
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
    <Panel id="friends-title" title="Friends" meta={friends.length > 0 ? friends.length : null}>
      <div>
        {loadError ? (
          <div className="flex items-center justify-between gap-2 px-3 py-3 text-sm text-muted-foreground sm:px-4">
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
          <p className="px-3 py-3 text-sm text-muted-foreground sm:px-4">Loading…</p>
        ) : (
          <>
            {friends.length === 0 && (
              <p className="px-3 py-3 text-sm text-muted-foreground sm:px-4">
                Add friends by email to pull them straight onto your trips.
              </p>
            )}
            <ul className="divide-y divide-border">
              {friends.map((f) => (
                <li
                  key={f.id}
                  className="group flex items-center gap-3 px-3 py-2 sm:px-4"
                >
                  <PersonAvatar
                    person={{
                      id: f.id,
                      name: f.displayName,
                      color: friendColor(f.id),
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {f.displayName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {f.email}
                    </p>
                  </div>
                  <IconButton
                    icon={X}
                    label={`Remove ${f.displayName}`}
                    tone="destructive"
                    reveal
                    onClick={() => void remove(f.id, f.displayName)}
                  />
                </li>
              ))}
            </ul>
            {/* The add row is the card's footer, like a ledger's totals row. */}
            <div className="border-t-2 border-border bg-muted/60 px-3 py-2.5 sm:px-4">
              <div className="flex items-center gap-2">
                <TextInput
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={submitKeys(add, () => setEmail(''))}
                  placeholder="friend@example.com"
                  aria-label="Friend's email"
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
    </Panel>
  )
}
