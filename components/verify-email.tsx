'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AUTH_CARD_CLASS, AuthFrame, ResendVerification } from '@/components/auth-frame'
import { CenteredNote } from '@/components/centered-note'
import { Field, TextInput } from '@/components/ui/field'
import { api, errorMessage } from '@/lib/api'
import { safeNextPath } from '@/lib/auth-links'
import { useAuth } from '@/lib/auth-store'

/** Landing page for the emailed confirmation link (/verify-email?token=…&next=…). */
export function VerifyEmail({ token, next }: { token: string | null; next: string | null }) {
  const { signInWith } = useAuth()
  const [error, setError] = useState<string | null>(token ? null : 'This link is incomplete.')
  // Tokens are single-use: StrictMode's second effect run would otherwise
  // spend it again and show "expired" over a sign-in that just worked.
  const started = useRef(false)

  useEffect(() => {
    if (!token || started.current) return
    started.current = true
    api
      .verifyEmail(token)
      .then((user) => {
        signInWith(user)
        // A full navigation, so the destination mounts its providers with the
        // new session rather than inheriting this page's signed-out tree.
        window.location.replace(safeNextPath(next) ?? '/')
      })
      .catch((err: unknown) => setError(errorMessage(err)))
  }, [token, next, signInWith])

  if (!error) return <CenteredNote>Confirming your email…</CenteredNote>

  return (
    <AuthFrame>
      <ExpiredLink message={error} />
    </AuthFrame>
  )
}

function ExpiredLink({ message }: { message: string }) {
  const [email, setEmail] = useState('')
  const valid = /^\S+@\S+\.\S+$/.test(email.trim())
  return (
    <div className={AUTH_CARD_CLASS}>
      <h1 className="text-base font-semibold text-foreground">Couldn&apos;t confirm your email</h1>
      <p role="alert" className="mt-2 text-sm text-muted-foreground">
        {/\p{P}$/u.test(message) ? message : `${message}.`} Links work once and expire after 24 hours. Enter your email for a new one.
      </p>
      <div className="mt-5">
        <Field label="Email">
          <TextInput
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
          />
        </Field>
      </div>
      {/* Keyed so a corrected address gets a fresh button, not a spent "Sent". */}
      <ResendVerification
        key={email.trim()}
        email={email.trim()}
        disabled={!valid}
        className="mt-4 w-full"
      />
      <p className="mt-4 text-center text-sm">
        <Link href="/" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  )
}

