'use client'

import { useEffect, useRef, useState } from 'react'
import { LogOut } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useAuth, useCurrentUser } from '@/lib/auth-store'
import { Button } from '@/components/ui/button'
import { Field, TextInput } from '@/components/ui/field'
import { useToast } from '@/components/ui/toast'

const PAY_INFO_MAX = 200

/** Your account, as trip-mates see it: for now, how they should pay you. */
export function AccountSheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const user = useCurrentUser()
  const { updatePayInfo, logout } = useAuth()
  const toast = useToast()
  const [payInfo, setPayInfo] = useState(user.payInfo ?? '')
  const [loaded, setLoaded] = useState(user.payInfo !== undefined)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  // Sign-in responses don't carry pay info, so read it fresh the first time.
  useEffect(() => {
    if (loaded) return
    let cancelled = false
    api
      .me()
      .then((me) => {
        if (cancelled) return
        setPayInfo(me.payInfo ?? '')
        setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [loaded])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await updatePayInfo(payInfo.trim() || null)
      toast('Saved')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="account-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className="m-auto w-[calc(100vw-2rem)] max-w-md rounded-lg border border-border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/50"
    >
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        <div>
          <h2 id="account-title" className="text-sm font-semibold">
            {user.displayName}
          </h2>
          <p className="text-xs text-muted-foreground">{user.email}</p>
        </div>
        <Field
          label="How to pay you"
          hint="Shown on settle-up plans to people who owe you, and in reminders you send."
          error={error}
        >
          <TextInput
            value={payInfo}
            onChange={(e) => setPayInfo(e.target.value)}
            maxLength={PAY_INFO_MAX}
            disabled={!loaded}
            placeholder="e.g. e-Transfer to you@bank.ca (autodeposit)"
          />
        </Field>
        <div className="flex justify-end gap-2">
          {/* The dashboard header drops its sign-out icon below sm; this is its home there. */}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mr-auto gap-1.5 text-muted-foreground sm:hidden"
            onClick={() => logout().catch(() => {})}
          >
            <LogOut className="size-3.5" aria-hidden />
            Sign out
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={saving || !loaded}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
