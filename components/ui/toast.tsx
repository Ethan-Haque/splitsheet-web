'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { X } from 'lucide-react'
import { errorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'

const TOAST_DURATION_MS = 5000
/** Older toasts are dropped beyond this, so the stack never buries the UI. */
const MAX_TOASTS = 3

const toastVariants = cva(
  'pointer-events-auto flex w-72 items-start gap-2 rounded-lg border bg-card px-3 py-2 text-sm shadow-lg',
  {
    variants: {
      variant: {
        default: 'border-border text-card-foreground',
        destructive: 'border-destructive/40 text-destructive',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

type ToastVariant = NonNullable<VariantProps<typeof toastVariants>['variant']>

type ToastItem = { id: number; message: string; variant: ToastVariant }

type ToastContextValue = {
  toast: (message: string, opts?: { variant?: ToastVariant }) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(0)

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback<ToastContextValue['toast']>(
    (message, opts) => {
      const id = nextId.current++
      setToasts((prev) =>
        [...prev, { id, message, variant: opts?.variant ?? 'default' }].slice(
          -MAX_TOASTS,
        ),
      )
      setTimeout(() => dismiss(id), TOAST_DURATION_MS)
    },
    [dismiss],
  )

  const value = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-end gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {toasts.map((t) => (
          <div key={t.id} role="status" className={cn(toastVariants({ variant: t.variant }))}>
            <span className="min-w-0 flex-1 break-words">{t.message}</span>
            <button
              type="button"
              aria-label="Dismiss"
              className="-mr-1 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground"
              onClick={() => dismiss(t.id)}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

/** Module-local: every caller so far wants useErrorToast. Export when one doesn't. */
function useToast(): ToastContextValue['toast'] {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within a ToastProvider')
  return ctx.toast
}

/** Shows any thrown error as a destructive toast (errorMessage-formatted). */
export function useErrorToast(): (err: unknown) => void {
  const toast = useToast()
  return useCallback(
    (err: unknown) => toast(errorMessage(err), { variant: 'destructive' }),
    [toast],
  )
}
