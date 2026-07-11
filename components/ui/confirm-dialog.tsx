'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type ConfirmOptions = {
  title: string
  description?: string
  confirmLabel?: string
  destructive?: boolean
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn | null>(null)

type PendingConfirm = { opts: ConfirmOptions; resolve: (ok: boolean) => void }

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null)

  const confirm = useCallback<ConfirmFn>(
    (opts) =>
      new Promise<boolean>((resolve) => {
        setPending((prev) => {
          prev?.resolve(false) // a newer request supersedes an unanswered one
          return { opts, resolve }
        })
      }),
    [],
  )

  const finish = (ok: boolean) => {
    setPending((prev) => {
      prev?.resolve(ok)
      return null
    })
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <ConfirmDialog key={pending.opts.title} opts={pending.opts} onFinish={finish} />
      )}
    </ConfirmContext.Provider>
  )
}

function ConfirmDialog({
  opts,
  onFinish,
}: {
  opts: ConfirmOptions
  onFinish: (ok: boolean) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  // showModal gives a focus trap, Escape handling, and ::backdrop for free.
  useEffect(() => {
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      onClose={() => onFinish(false)}
      onClick={(e) => {
        // Clicks on the backdrop land on the <dialog> element itself.
        if (e.target === ref.current) onFinish(false)
      }}
      className="m-auto w-[calc(100vw-2rem)] max-w-sm rounded-lg border border-border bg-card p-4 text-card-foreground shadow-xl backdrop:bg-black/50"
    >
      <h2 className="text-sm font-semibold">{opts.title}</h2>
      {opts.description && (
        <p className="mt-1.5 text-sm text-muted-foreground">{opts.description}</p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => onFinish(false)} autoFocus>
          Cancel
        </Button>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            opts.destructive &&
              'border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive',
          )}
          onClick={() => onFinish(true)}
        >
          {opts.confirmLabel ?? 'Confirm'}
        </Button>
      </div>
    </dialog>
  )
}

/**
 * Async replacement for window.confirm:
 * `if (!(await confirm({ title: '…', destructive: true }))) return`
 */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm must be used within a ConfirmProvider')
  return ctx
}
