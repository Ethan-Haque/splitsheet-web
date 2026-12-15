'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AuthCard, AuthFrame } from '@/components/auth-frame'
import { Button } from '@/components/ui/button'
import { PasswordRequirements } from '@/components/password-requirements'
import { Field, PasswordInput, TextInput } from '@/components/ui/field'
import { ApiError, api, errorMessage } from '@/lib/api'
import { type FieldErrors, emailError, validateNewPassword } from '@/lib/auth-validation'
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
  const [fieldError, setFieldError] = useState<string | undefined>()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (pending) return
    setError(null)
    const invalid = emailError(email)
    setFieldError(invalid)
    if (invalid) return
    setPending(true)
    try {
      await api.forgotPassword(email.trim())
      setSent(true)
    } catch (err) {
      if (err instanceof ApiError && err.fields?.email) setFieldError(err.fields.email)
      else setError(errorMessage(err))
    } finally {
      setPending(false)
    }
  }

  if (sent) {
    return (
      <AuthFrame>
        <AuthCard
          title="Check your inbox"
          // Worded as "if": the server answers the same for unknown addresses.
          description={
            <>
              If an account uses{' '}
              <span className="font-medium text-foreground">{email.trim()}</span>, a link to
              reset its password is on the way. It works for 1 hour.
            </>
          }
        >
          <BackToSignIn />
        </AuthCard>
      </AuthFrame>
    )
  }

  return (
    <AuthFrame>
      <AuthCard
        onSubmit={submit}
        title="Reset your password"
        description="Enter your account’s email and we’ll send you a link."
      >
        <div className="mt-5">
          <Field label="Email" error={fieldError}>
            <TextInput
              type="email"
              name="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (fieldError) setFieldError(emailError(e.target.value))
              }}
              placeholder="you@example.com"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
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
      </AuthCard>
      <BackToSignIn />
    </AuthFrame>
  )
}

/** /reset-password?token=…: sets a new password, which also signs in. */
export function ResetPassword({ token }: { token: string | null }) {
  const { signInWith } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<FieldErrors>({})
  const [attempted, setAttempted] = useState(false)
  /** Only an expired or spent token, not an outage, earns the "new link" way out. */
  const [linkDead, setLinkDead] = useState(false)

  function change(next: { password: string; confirm: string }) {
    setPassword(next.password)
    setConfirm(next.confirm)
    if (attempted) setFields(validateNewPassword(next))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (pending || !token) return
    setAttempted(true)
    setError(null)
    setLinkDead(false)
    const found = validateNewPassword({ password, confirm })
    setFields(found)
    if (Object.keys(found).length > 0) return
    setPending(true)
    try {
      const user = await api.resetPassword(token, password)
      signInWith(user)
      window.location.replace('/')
    } catch (err) {
      if (err instanceof ApiError && err.fields?.password) {
        setFields({ password: err.fields.password })
      } else {
        setError(errorMessage(err))
        setLinkDead(err instanceof ApiError && err.code === 'token_invalid')
      }
      setPending(false)
    }
  }

  if (!token) {
    return (
      <AuthFrame>
        <AuthCard
          title="This link is incomplete"
          description="Open the link from your email again, or ask for a new one."
        >
          <Link
            href="/forgot-password"
            className="mt-4 inline-block text-sm font-medium text-primary hover:underline"
          >
            Send a new link
          </Link>
        </AuthCard>
      </AuthFrame>
    )
  }

  return (
    <AuthFrame>
      <AuthCard
        onSubmit={submit}
        title="Choose a new password"
        description="This signs you out on every other device."
      >
        <div className="mt-5 flex flex-col gap-4">
          <Field
            label="New password"
            error={fields.password}
            hint={<PasswordRequirements password={password} showMissing={attempted} />}
          >
            <PasswordInput
              name="password"
              value={password}
              onChange={(e) => change({ password: e.target.value, confirm })}
              placeholder="••••••••"
              autoComplete="new-password"
              required
            />
          </Field>
          <Field label="Confirm password" error={fields.confirm}>
            <PasswordInput
              name="confirm-password"
              value={confirm}
              onChange={(e) => change({ password, confirm: e.target.value })}
              placeholder="••••••••"
              autoComplete="new-password"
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
      </AuthCard>
      <BackToSignIn />
    </AuthFrame>
  )
}
