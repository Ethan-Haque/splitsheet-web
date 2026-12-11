'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AUTH_CARD_CLASS, AuthFrame, CheckInbox } from '@/components/auth-frame'
import { PasswordRequirements } from '@/components/password-requirements'
import { Button } from '@/components/ui/button'
import { Field, TextInput } from '@/components/ui/field'
import { ApiError, errorMessage } from '@/lib/api'
import {
  type FieldErrors,
  normalizeEmail,
  validateSignIn,
  validateSignUp,
} from '@/lib/auth-validation'
import { useAuth } from '@/lib/auth-store'

type Mode = 'login' | 'register'
type FieldName = 'displayName' | 'email' | 'password' | 'confirm'

/** How long the submit button rests after a 429, so a retry can't re-trip it. */
const RATE_LIMIT_COOLDOWN_MS = 30_000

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
  const [values, setValues] = useState<Record<FieldName, string>>({
    displayName: '',
    email: '',
    password: '',
    confirm: '',
  })
  const [pending, setPending] = useState(false)
  /** Problems with the form as a whole: wrong credentials, rate limits, outages. */
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<FieldErrors>({})
  /** The email field's error is the "already have an account" one, with its links. */
  const [emailTaken, setEmailTaken] = useState(false)
  /** After a first submit attempt, errors update as the user types. */
  const [attempted, setAttempted] = useState(false)
  const [coolingDown, setCoolingDown] = useState(false)
  /** Bumped to move focus to the first invalid field once errors render. */
  const [focusTick, setFocusTick] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (focusTick === 0) return
    formRef.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus()
  }, [focusTick])

  useEffect(() => {
    if (!coolingDown) return
    const timer = setTimeout(() => setCoolingDown(false), RATE_LIMIT_COOLDOWN_MS)
    return () => clearTimeout(timer)
  }, [coolingDown])

  function validate(mode: Mode, v: Record<FieldName, string>): FieldErrors {
    return mode === 'login' ? validateSignIn(v) : validateSignUp(v)
  }

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setFields({})
    setEmailTaken(false)
    setAttempted(false)
  }

  function change(name: FieldName, value: string) {
    const nextValues = { ...values, [name]: value }
    setValues(nextValues)
    if (name === 'email') setEmailTaken(false)
    // Only fields already showing an error are re-checked while typing, so a
    // message clears the moment it's fixed without nagging mid-word. Editing
    // the password re-checks its confirmation too.
    const recheck: FieldName[] = name === 'password' ? ['password', 'confirm'] : [name]
    if (!recheck.some((f) => fields[f]) && !attempted) return
    const found = validate(mode, nextValues)
    setFields((prev) => {
      const out = { ...prev }
      for (const f of recheck) {
        if (prev[f] || attempted) out[f] = found[f]
      }
      return out
    })
  }

  /** On leaving a field, check it if something was typed: tabbing past is not a mistake. */
  function blur(name: FieldName) {
    if (!values[name] || emailTaken) return
    const found = validate(mode, values)
    setFields((prev) => ({ ...prev, [name]: found[name] }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (pending || coolingDown) return
    setAttempted(true)
    setError(null)
    setEmailTaken(false)

    const found = validate(mode, values)
    setFields(found)
    if (Object.keys(found).length > 0) {
      setFocusTick((t) => t + 1)
      return
    }

    setPending(true)
    const email = values.email.trim()
    try {
      if (mode === 'login') {
        await login(email, values.password)
      } else {
        setAwaiting(await register(email, values.password, values.displayName.trim(), next))
        setValues((v) => ({ ...v, password: '', confirm: '' }))
      }
    } catch (err) {
      showServerError(err, email)
    } finally {
      setPending(false)
    }
  }

  function showServerError(err: unknown, email: string) {
    if (!(err instanceof ApiError)) {
      setError(errorMessage(err))
      return
    }
    if (err.code === 'email_unverified') {
      setAwaiting(normalizeEmail(email))
      return
    }
    if (err.code === 'email_taken') {
      setEmailTaken(true)
      setFields({ email: err.message })
      setFocusTick((t) => t + 1)
      return
    }
    if (err.code === 'rate_limited') {
      setCoolingDown(true)
      setError(err.message)
      return
    }
    if (mode === 'login' && err.status === 401) {
      setError('Incorrect email or password.')
      return
    }
    const { _: formLevel, ...perField } = err.fields ?? {}
    if (Object.keys(perField).length > 0) {
      // The field messages say what's wrong; a generic "Validation failed"
      // above them would only add noise.
      setFields(perField)
      setError(formLevel ?? null)
      setFocusTick((t) => t + 1)
      return
    }
    setError(formLevel ?? err.message)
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

  const emailError = emailTaken ? (
    <>
      {fields.email}.{' '}
      <button
        type="button"
        onClick={() => switchMode('login')}
        className="font-medium text-primary underline"
      >
        Sign in instead
      </button>{' '}
      or{' '}
      <Link href="/forgot-password" className="font-medium text-primary underline">
        reset your password
      </Link>
      .
    </>
  ) : (
    fields.email
  )

  return (
    <AuthFrame aside={aside}>
      {banner}

      <form ref={formRef} onSubmit={submit} noValidate className={AUTH_CARD_CLASS}>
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
                name="name"
                value={values.displayName}
                onChange={(e) => change('displayName', e.target.value)}
                onBlur={() => blur('displayName')}
                placeholder="Your name"
                autoComplete="name"
                maxLength={100}
                required
              />
            </Field>
          )}
          <Field label="Email" error={emailError}>
            <TextInput
              type="email"
              name="email"
              value={values.email}
              onChange={(e) => change('email', e.target.value)}
              onBlur={() => blur('email')}
              placeholder="you@example.com"
              autoComplete={mode === 'login' ? 'username' : 'email'}
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          </Field>
          <Field
            label="Password"
            error={fields.password}
            hint={
              mode === 'register' && (
                <PasswordRequirements password={values.password} showMissing={attempted} />
              )
            }
          >
            <TextInput
              type="password"
              name="password"
              value={values.password}
              onChange={(e) => change('password', e.target.value)}
              onBlur={() => blur('password')}
              placeholder="••••••••"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
            />
          </Field>
          {mode === 'register' && (
            <Field label="Confirm password" error={fields.confirm}>
              <TextInput
                type="password"
                name="confirm-password"
                value={values.confirm}
                onChange={(e) => change('confirm', e.target.value)}
                onBlur={() => blur('confirm')}
                placeholder="••••••••"
                autoComplete="new-password"
                required
              />
            </Field>
          )}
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

        <Button type="submit" disabled={pending || coolingDown} className="mt-5 w-full">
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
