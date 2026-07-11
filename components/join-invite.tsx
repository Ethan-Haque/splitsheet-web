'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { api, ApiError, errorMessage, type InvitePreview } from '@/lib/api'
import { useAuth } from '@/lib/auth-store'
import { tripPath } from '@/lib/routes'
import { AuthScreen } from '@/components/auth-screen'
import { Button, buttonVariants } from '@/components/ui/button'

/** Landing page for a shared invite link (/join/[code]).
    Auth comes from the root-layout Providers. */
export function JoinInvite({ code }: { code: string }) {
  return <JoinGate code={code} />
}

type PreviewState =
  | { name: 'loading' }
  | { name: 'invalid' }
  | { name: 'error'; message: string }
  | { name: 'ready'; preview: InvitePreview }

function JoinGate({ code }: { code: string }) {
  const { status } = useAuth()
  const [preview, setPreview] = useState<PreviewState>({ name: 'loading' })
  const [joinError, setJoinError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  // Accepting is idempotent server-side, but the guard avoids duplicate
  // requests from StrictMode double-effects or auth status flaps.
  const accepted = useRef(false)

  useEffect(() => {
    let cancelled = false
    api
      .previewInvite(code)
      .then((p) => {
        if (!cancelled) setPreview({ name: 'ready', preview: p })
      })
      .catch((err) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 404) {
          setPreview({ name: 'invalid' })
        } else {
          setPreview({ name: 'error', message: errorMessage(err) })
        }
      })
    return () => {
      cancelled = true
    }
  }, [code, attempt])

  useEffect(() => {
    if (status !== 'signedIn' || preview.name !== 'ready') return
    if (accepted.current) return
    accepted.current = true
    api
      .acceptInvite(code)
      .then((trip) => {
        // Full navigation so the app loads trips fresh (including this one);
        // replace() keeps the join page out of history.
        window.location.replace(tripPath(trip.id))
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          setPreview({ name: 'invalid' })
        } else {
          setJoinError(errorMessage(err))
        }
      })
  }, [status, preview, code])

  if (preview.name === 'invalid') {
    return (
      <Centered>
        <p className="text-sm text-muted-foreground">
          This invite link isn&apos;t valid — it may have expired.
        </p>
        <Link href="/" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Go to Splitsheet
        </Link>
      </Centered>
    )
  }

  if (preview.name === 'error') {
    return (
      <Centered>
        <p className="text-sm text-muted-foreground">{preview.message}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setPreview({ name: 'loading' })
            setAttempt((a) => a + 1)
          }}
        >
          Retry
        </Button>
      </Centered>
    )
  }

  if (preview.name === 'loading' || status === 'loading') {
    return (
      <Centered>
        <p className="text-sm text-muted-foreground">Checking your invite…</p>
      </Centered>
    )
  }

  const { tripName } = preview.preview

  if (status === 'signedOut') {
    return (
      <AuthScreen
        defaultMode="register"
        banner={
          <p className="mb-4 rounded-lg border border-border bg-card px-4 py-3 text-center text-sm text-foreground">
            You&apos;ve been invited to join{' '}
            <span className="font-semibold">{tripName}</span>. Sign in or create
            an account to accept.
          </p>
        }
      />
    )
  }

  if (joinError) {
    return (
      <Centered>
        <p className="text-sm text-destructive">{joinError}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            accepted.current = false
            setJoinError(null)
            setAttempt((a) => a + 1)
          }}
        >
          Retry
        </Button>
      </Centered>
    )
  }

  return (
    <Centered>
      <p className="text-sm text-muted-foreground">Joining {tripName}…</p>
    </Centered>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-4 text-center">
      {children}
    </div>
  )
}
