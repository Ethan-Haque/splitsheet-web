'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AUTH_CARD_CLASS, AuthFrame, CheckInbox } from '@/components/auth-frame'
import { Button } from '@/components/ui/button'
import { Field, TextInput } from '@/components/ui/field'
import { ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-store'

type Mode = 'login' | 'register'

export function AuthScreen({
  banner,
  aside,
  defaultMode = 'login',
  next,
}: {
  /** Shown between the logo and the form, e.g. an invite greeting. */
  banner?: React.ReactNode
  /** Second column beside the form on lg+, below it otherwise. */
  aside?: React.ReactNode
  defaultMode?: Mode
  /** Where the emailed verify link should land, e.g. back on an invite. */
  next?: string
} = {}) {
  const { login, register } = useAuth()
  const [mode, setMode] = useState<Mode>(defaultMode)
  /** Set once there's a confirmation link waiting in this inbox. */
  const [awaiting, setAwaiting] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setFields({})
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    setFields({})
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        setAwaiting(await register(email, password, displayName, next))
        setPassword('')
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'email_unverified') {
        setAwaiting(email.trim().toLowerCase())
        return
      }
      setError(errorMessage(err))
      if (err instanceof ApiError && err.fields) setFields(err.fields)
    } finally {
      setPending(false)
    }
  }

  if (awaiting) {
    return (
      <AuthFrame aside={aside}>
        {banner}
        <CheckInbox
          email={awaiting}
          onBack={() => {
            setAwaiting(null)
            switchMode('login')
          }}
        />
      </AuthFrame>
    )
  }

  return (
    <AuthFrame aside={aside}>
      {banner}

      <form onSubmit={submit} className={AUTH_CARD_CLASS}>
        <h1 className="text-base font-semibold text-foreground">
          {mode === 'login' ? 'Sign in' : 'Create your account'}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === 'login'
            ? 'Welcome back — your trips are waiting.'
            : 'Track and split trip expenses with your crew.'}
        </p>

        <div className="mt-5 flex flex-col gap-4">
          {mode === 'register' && (
            <Field label="Name" error={fields.displayName}>
              <TextInput
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
                required
              />
            </Field>
          )}
          <Field label="Email" error={fields.email}>
            <TextInput
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </Field>
          <Field label="Password" error={fields.password}>
            <TextInput
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'At least 8 characters' : '••••••••'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              minLength={mode === 'register' ? 8 : undefined}
            />
          </Field>
        </div>

        {mode === 'login' && (
          <Link
            href="/forgot-password"
            className="mt-2 inline-block text-xs font-medium text-primary hover:underline"
          >
            Forgot password?
          </Link>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" disabled={pending} className="mt-5 w-full">
          {pending ? 'One moment…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-muted-foreground">
        {mode === 'login' ? (
          <>
            No account?{' '}
            <button
              type="button"
              onClick={() => switchMode('register')}
              className="font-medium text-primary hover:underline"
            >
              Create one
            </button>
          </>
        ) : (
          <>
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="font-medium text-primary hover:underline"
            >
              Sign in
            </button>
          </>
        )}
      </p>
    </AuthFrame>
  )
}
