'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TextInput } from '@/components/ui/field'
import { submitKeys } from '@/components/money-input'
import { ApiError, errorMessage } from '@/lib/api'
import { parseInviteInput } from '@/lib/invites'

export function JoinTripRow({
  onJoin,
  onClose,
}: {
  onJoin: (code: string) => Promise<void>
  onClose: () => void
}) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function join() {
    const parsed = parseInviteInput(code)
    if (!parsed || busy) return
    setBusy(true)
    setError(null)
    try {
      await onJoin(parsed)
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 404
          ? "That invite link doesn't work — it may have expired or already been used."
          : errorMessage(err),
      )
      setBusy(false)
    }
  }

  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-center gap-2">
        <TextInput
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={submitKeys(join, onClose)}
          placeholder="Paste an invite link or code"
          aria-label="Invite link or code"
          // Codes are read character by character, but the prompt to paste one
          // reads better in the body face.
          className="min-w-0 flex-1 font-mono placeholder:font-sans sm:max-w-xs"
        />
        <Button size="sm" onClick={join} disabled={busy || code.trim() === ''}>
          {busy ? 'Joining…' : 'Join'}
        </Button>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close">
          <X className="size-4" aria-hidden />
        </Button>
      </div>
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
    </div>
  )
}
