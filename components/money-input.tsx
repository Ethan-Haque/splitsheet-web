'use client'

import { cn } from '@/lib/utils'

/** Enter submits, Escape cancels; safe during IME composition. */
export function submitKeys(onSubmit: () => void, onCancel: () => void) {
  return (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) onSubmit()
    if (e.key === 'Escape') onCancel()
  }
}

/** Currency-prefixed decimal input for the inline add rows. */
export function MoneyInput({
  currency,
  value,
  onChange,
  onSubmit,
  onCancel,
  className,
  variant = 'boxed',
  readOnly = false,
  title,
}: {
  currency: string
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
  className?: string
  /** `cell` is borderless and fills its parent, for editing inside a ledger column. */
  variant?: 'boxed' | 'cell'
  /** Shown but computed elsewhere (e.g. an itemized bill's total). */
  readOnly?: boolean
  title?: string
}) {
  const cell = variant === 'cell'
  return (
    <div
      className={cn(
        'flex items-center text-sm focus-within:ring-2 focus-within:ring-ring',
        cell
          ? '-mx-1 rounded-sm px-1'
          : 'rounded-sm border border-input bg-card pl-2',
      )}
    >
      <span className={cn('text-muted-foreground', cell && 'text-xs')}>
        {currency}
      </span>
      <input
        inputMode="decimal"
        placeholder="0.00"
        aria-label="Amount"
        value={value}
        readOnly={readOnly}
        title={title}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={submitKeys(onSubmit, onCancel)}
        className={cn(
          'bg-transparent text-right font-mono tabular-nums text-foreground outline-none',
          cell ? 'min-w-0 flex-1 pl-1' : 'w-24 px-1 py-1.5',
          readOnly && 'text-muted-foreground',
          className,
        )}
      />
    </div>
  )
}
