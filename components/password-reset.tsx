'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AUTH_CARD_CLASS, AuthFrame } from '@/components/auth-frame'
import { Button } from '@/components/ui/button'
import { Field, TextInput } from '@/components/ui/field'
import { ApiError, api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-store'

function BackToSignIn() {
  return (
    <p className="mt-4 text-center text-sm">
      <Link href="/" className="font-medium text-primary hover:underline">
        Back to sign in
      </Link>
    </p>
  )
}

/** /forgot-password: asks for an address and mails a reset link to it. */
export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    try {
      await api.forgotPassword(email)
      setSent(true)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setPending(false)
    }
  }

  if (sent) {
    return (
      <AuthFrame>
        <div className={AUTH_CARD_CLASS}>
          <h1 className="text-base font-semibold text-foreground">Check your inbox</h1>
          {/* Worded as "if": the server answers the same for unknown addresses. */}
          <p className="mt-2 text-sm text-muted-foreground">
            If an account uses <span className="font-medium text-foreground">{email}</span>,
            a link to reset its password is on the way. It works for 1 hour.
          </p>
          <BackToSignIn />
        </div>
      </AuthFrame>
    )
  }

  return (
    <AuthFrame>
      <form onSubmit={submit} className={AUTH_CARD_CLASS}>
        <h1 className="text-base font-semibold text-foreground">Reset your password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter your account&apos;s email and we&apos;ll send you a link.
        </p>
        <div className="mt-5">
          <Field label="Email">
            <TextInput
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </Field>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending} className="mt-5 w-full">
          {pending ? 'Sending…' : 'Send reset link'}
        </Button>
      </form>
      <BackToSignIn />
    </AuthFrame>
  )
}

/** /reset-password?token=…: sets a new password, which also signs in. */
export function ResetPassword({ token }: { token: string | null }) {
  const { signInWith } = useAuth()
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | undefined>()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (pending || !token) return
    setPending(true)
    setError(null)
    setFieldError(undefined)
    try {
      const user = await api.resetPassword(token, password)
      signInWith(user)
      window.location.replace('/')
    } catch (err) {
      setError(errorMessage(err))
      if (err instanceof ApiError) setFieldError(err.fields?.password)
      setPending(false)
    }
  }

  if (!token) {
    return (
      <AuthFrame>
        <div className={AUTH_CARD_CLASS}>
          <h1 className="text-base font-semibold text-foreground">This link is incomplete</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Open the link from your email again, or ask for a new one.
          </p>
          <Link
            href="/forgot-password"
            className="mt-4 inline-block text-sm font-medium text-primary hover:underline"
          >
            Send a new link
          </Link>
        </div>
      </AuthFrame>
    )
  }

  // An expired or spent token only shows up on submit; offer the way out then.
  const linkDead = error !== null && fieldError === undefined

  return (
    <AuthFrame>
      <form onSubmit={submit} className={AUTH_CARD_CLASS}>
        <h1 className="text-base font-semibold text-foreground">Choose a new password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This signs you out on every other device.
        </p>
        <div className="mt-5">
          <Field label="New password" error={fieldError}>
            <TextInput
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </Field>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
            {linkDead && (
              <>
                {' '}
                <Link href="/forgot-password" className="font-medium underline">
                  Send a new link
                </Link>
              </>
            )}
          </p>
        )}
        <Button type="submit" disabled={pending} className="mt-5 w-full">
          {pending ? 'Saving…' : 'Save and sign in'}
        </Button>
      </form>
      <BackToSignIn />
    </AuthFrame>
  )
}
