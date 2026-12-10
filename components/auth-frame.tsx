'use client'

import { useState } from 'react'
import { Table2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { api, errorMessage } from '@/lib/api'

/** The logo-over-a-card page every signed-out screen shares. */
export function AuthFrame({
  aside,
  children,
}: {
  /** Second column beside the content on lg+, below it otherwise. */
  aside?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
      <div
        className={cn(
          'w-full max-w-sm',
          aside && 'lg:grid lg:max-w-4xl lg:grid-cols-2 lg:items-center lg:gap-12',
        )}
      >
        <div className={cn(aside && 'mx-auto w-full max-w-sm')}>
          <div className="mb-6 flex items-center justify-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Table2 className="size-5" aria-hidden />
            </span>
            <span className="text-xl font-semibold tracking-tight text-foreground">
              Splitsheet
            </span>
          </div>
          {children}
        </div>

        {aside && <div className="mx-auto mt-10 w-full max-w-sm lg:mt-0">{aside}</div>}
      </div>
    </div>
  )
}

export const AUTH_CARD_CLASS = 'rounded-lg border border-border bg-card p-6'

/** "Check your inbox" — after registering, or after a login the server refused as unverified. */
export function CheckInbox({
  email,
  onBack,
}: {
  email: string
  onBack: () => void
}) {
  return (
    <div className={AUTH_CARD_CLASS}>
      <h1 className="text-base font-semibold text-foreground">Check your inbox</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We sent a confirmation link to{' '}
        <span className="font-medium text-foreground">{email}</span>. Open it to
        finish signing in.
      </p>
      <ResendVerification email={email} className="mt-5 w-full" />
      <button
        type="button"
        onClick={onBack}
        className="mt-4 w-full text-center text-sm font-medium text-primary hover:underline"
      >
        Back to sign in
      </button>
    </div>
  )
}

/**
 * The server answers resend identically whether or not the address has an
 * unverified account, so "sent" here only means the request went through.
 */
export function ResendVerification({
  email,
  className,
  disabled = false,
}: {
  email: string
  className?: string
  disabled?: boolean
}) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function resend() {
    setState('sending')
    setError(null)
    try {
      await api.resendVerification(email)
      setState('sent')
    } catch (err) {
      setError(errorMessage(err))
      setState('idle')
    }
  }

  return (
    <>
      <Button
        variant="outline"
        className={className}
        disabled={disabled || state !== 'idle'}
        onClick={resend}
      >
        {state === 'sending'
          ? 'Sending…'
          : state === 'sent'
            ? 'Sent — check your inbox'
            : 'Resend the email'}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  )
}
