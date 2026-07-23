'use client'

import { useState } from 'react'
import { Table2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-store'

const INPUT_CLASS =
  'w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring'

type Mode = 'login' | 'register'

export function AuthScreen({
  banner,
  aside,
  defaultMode = 'login',
}: {
  /** Shown between the logo and the form, e.g. an invite greeting. */
  banner?: React.ReactNode
  /** Second column beside the form on lg+, below it otherwise. */
  aside?: React.ReactNode
  defaultMode?: Mode
} = {}) {
  const { login, register } = useAuth()
  const [mode, setMode] = useState<Mode>(defaultMode)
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
        await register(email, password, displayName)
      }
    } catch (err) {
      setError(errorMessage(err))
      if (err instanceof ApiError && err.fields) setFields(err.fields)
    } finally {
      setPending(false)
    }
  }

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

          {banner}

          <form
            onSubmit={submit}
            className="rounded-lg border border-border bg-card p-6"
          >
            <h1 className="text-base font-semibold text-foreground">
              {mode === 'login' ? 'Sign in' : 'Create your account'}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === 'login'
                ? 'Welcome back â€” your trips are waiting.'
                : 'Track and split trip expenses with your crew.'}
            </p>

            <div className="mt-5 flex flex-col gap-4">
              {mode === 'register' && (
                <Field label="Name" error={fields.displayName}>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    autoComplete="name"
                    required
                    className={INPUT_CLASS}
                  />
                </Field>
              )}
              <Field label="Email" error={fields.email}>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label="Password" error={fields.password}>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                  className={INPUT_CLASS}
                />
              </Field>
            </div>

            {error && (
              <p role="alert" className="mt-4 text-sm text-destructive">
                {error}
              </p>
            )}

            <Button type="submit" disabled={pending} className="mt-5 w-full">
              {pending
                ? 'One momentâ€¦'
                : mode === 'login'
                  ? 'Sign in'
                  : 'Create account'}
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
        </div>

        {aside && <div className="mx-auto mt-10 w-full max-w-sm lg:mt-0">{aside}</div>}
      </div>
    </div>
  )
}
