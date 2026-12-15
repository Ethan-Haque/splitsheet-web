'use client'

import { useState } from 'react'
import { AuthShowcase } from '@/components/auth-showcase'
import { BrandMark } from '@/components/brand-mark'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'

/**
 * The page every signed-out screen shares: a top bar like the dashboard's,
 * then the content beside a second column. That column is the product
 * showcase unless the page brings its own (the invite page's sheet tease),
 * or passes `aside={null}` for none.
 *
 * The default showcase is desktop-only: on a phone the form is the page. A
 * page's own aside stacks under the content there instead, since it says
 * something about this visit in particular.
 */
export function AuthFrame({
  aside,
  intro,
  children,
}: {
  aside?: React.ReactNode
  /** Phone-only lines above the content, standing in for the hidden showcase. */
  intro?: React.ReactNode
  children: React.ReactNode
}) {
  const showcase = aside === undefined
  const second = showcase ? <AuthShowcase /> : aside

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-border bg-card">
        <div className="flex items-center gap-2 px-4 py-2.5 sm:px-6">
          <div className="mr-auto">
            <BrandMark />
          </div>
          <ThemeToggle />
        </div>
      </header>

      <div className={cn('flex flex-1 flex-col', second && 'lg:grid lg:grid-cols-2')}>
        {/* Top-aligned on phones: a centred card leaves dead space above it,
            and jumps when the on-screen keyboard resizes the viewport. */}
        <main className="flex flex-1 items-start justify-center px-4 pb-10 pt-6 sm:items-center sm:px-6 sm:py-10">
          <div className="w-full max-w-sm">
            {intro && showcase && <div className="mb-5 lg:hidden">{intro}</div>}
            {children}
          </div>
        </main>

        {second && (
          <aside
            aria-label={showcase ? 'About Splitsheet' : undefined}
            className={cn(
              'items-center justify-center border-border bg-muted/40 px-4 py-10 sm:px-6 lg:border-l lg:px-12',
              showcase ? 'hidden lg:flex' : 'flex border-t lg:border-t-0',
            )}
          >
            <div className="w-full max-w-sm lg:max-w-md">{second}</div>
          </aside>
        )}
      </div>
    </div>
  )
}

/**
 * The card a signed-out screen's content sits in: a ledger card, with an
 * optional tab strip across its top (sign in / create account). Rendered as
 * a <form> when given `onSubmit`, so the card is the form's own border.
 */
export function AuthCard({
  title,
  description,
  tabs,
  panel,
  onSubmit,
  formRef,
  children,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  /** A tab strip, drawn as the card's top edge. */
  tabs?: React.ReactNode
  /** Makes the body the tabpanel of the strip's selected tab. */
  panel?: { id: string; labelledBy: string }
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void
  formRef?: React.Ref<HTMLFormElement>
  children?: React.ReactNode
}) {
  const body = (
    <div
      id={panel?.id}
      role={panel ? 'tabpanel' : undefined}
      aria-labelledby={panel?.labelledBy}
      // 16px inputs on phones: iOS Safari zooms the page into any field
      // whose text is smaller, and doesn't zoom back out.
      className="p-4 max-sm:[&_input]:text-base sm:p-6"
    >
      <h1 className="text-lg font-semibold tracking-tight text-foreground">{title}</h1>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      {children}
    </div>
  )
  const className = 'overflow-hidden rounded-lg border border-border bg-card shadow-sm'

  return onSubmit ? (
    <form ref={formRef} onSubmit={onSubmit} noValidate className={className}>
      {tabs}
      {body}
    </form>
  ) : (
    <div className={className}>
      {tabs}
      {body}
    </div>
  )
}

/** "Check your inbox" — after registering, or after a login the server refused as unverified. */
export function CheckInbox({
  email,
  onBack,
}: {
  email: string
  onBack: () => void
}) {
  return (
    <AuthCard
      title="Check your inbox"
      description={
        <>
          We sent a confirmation link to{' '}
          <span className="font-medium text-foreground">{email}</span>. Open it to
          finish signing in.
        </>
      }
    >
      <ResendVerification email={email} className="mt-5 w-full" />
      <button
        type="button"
        onClick={onBack}
        className="mt-4 w-full text-center text-sm font-medium text-primary hover:underline"
      >
        Back to sign in
      </button>
    </AuthCard>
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
