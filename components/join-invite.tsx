'use client'

import { useEffect, useState } from 'react'
import { TransitionLink as Link } from '@/components/transition-link'
import { api, ApiError, errorMessage, type InvitePreview } from '@/lib/api'
import { useAuth } from '@/lib/auth-store'
import { tripPath } from '@/lib/routes'
import { AuthScreen } from '@/components/auth-screen'
import { CenteredNote } from '@/components/centered-note'
import { InviteAppTease } from '@/components/invite-app-tease'
import { InvitePreviewCard } from '@/components/invite-preview-card'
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
  const { status, user } = useAuth()
  const signedIn = status === 'signedIn'
  const [preview, setPreview] = useState<PreviewState>({ name: 'loading' })
  const [joinError, setJoinError] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Refetched on sign-in too: whether the invite was sent to this account
    // is only known once the request carries a session.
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
  }, [code, attempt, signedIn])

  function join() {
    if (joining) return
    setJoining(true)
    setJoinError(null)
    api
      .acceptInvite(code)
      .then((trip) => {
        // Full navigation so the app loads trips fresh (including this one);
        // replace() keeps the join page out of history.
        window.location.replace(tripPath(trip.id))
      })
      .catch((err) => {
        setJoining(false)
        if (err instanceof ApiError && err.status === 404) {
          setPreview({ name: 'invalid' })
        } else {
          setJoinError(errorMessage(err))
        }
      })
  }

  if (preview.name === 'invalid') {
    return (
      <CenteredNote>
        <p>
          This invite link isn&apos;t valid — it may have expired, been revoked,
          or already been used.
        </p>
        <Link href="/" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Go to Splitsheet
        </Link>
      </CenteredNote>
    )
  }

  if (preview.name === 'error') {
    return (
      <CenteredNote>
        <p>{preview.message}</p>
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
      </CenteredNote>
    )
  }

  if (preview.name === 'loading' || status === 'loading') {
    return <CenteredNote>Checking your invite…</CenteredNote>
  }

  const card = (
    <>
      <p className="mb-2 text-center text-sm text-muted-foreground">
        You&apos;ve been invited to
      </p>
      <InvitePreviewCard preview={preview.preview} />
    </>
  )
  const tease = <InviteAppTease members={preview.preview.members} />

  // Signing in re-renders this component signed-in, landing on the confirm
  // step below — so the Join button stays the only path that accepts.
  if (status === 'signedOut') {
    return (
      <AuthScreen
        defaultMode="register"
        next={`/join/${encodeURIComponent(code)}`}
        banner={<div className="mb-4">{card}</div>}
        aside={tease}
      />
    )
  }

  // Same shell as AuthScreen's, so flipping to signed-in mid-page keeps the
  // card and the tease where they were.
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-sm lg:grid lg:max-w-4xl lg:grid-cols-2 lg:items-center lg:gap-12">
        <div className="mx-auto w-full max-w-sm">
          {card}

          {preview.preview.sentToYou === false && (
            <p className="mt-4 rounded-md border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              This invite was emailed to{' '}
              <span className="font-medium text-foreground">{preview.preview.sentTo}</span>,
              but you&apos;re signed in as{' '}
              <span className="font-medium text-foreground">{user?.email}</span>. Joining
              gives this account the spot it was meant for.
            </p>
          )}

          {joinError && (
            <p role="alert" className="mt-4 text-center text-sm text-destructive">
              {joinError}
            </p>
          )}

          <Button onClick={join} disabled={joining} className="mt-4 w-full">
            {joining ? 'Joining…' : 'Join trip'}
          </Button>
          <p className="mt-3 text-center text-sm">
            <Link href="/" className="text-muted-foreground hover:underline">
              Not now
            </Link>
          </p>
        </div>

        <div className="mx-auto mt-10 w-full max-w-sm lg:mt-0">{tease}</div>
      </div>
    </div>
  )
}
