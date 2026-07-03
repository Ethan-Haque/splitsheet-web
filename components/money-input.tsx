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
}: {
  currency: string
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
  className?: string
}) {
  return (
    <div className="flex items-center rounded-sm border border-input bg-card pl-2 text-sm focus-within:ring-2 focus-within:ring-ring">
      <span className="text-muted-foreground">{currency}</span>
      <input
        inputMode="decimal"
        placeholder="0.00"
        aria-label="Amount"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={submitKeys(onSubmit, onCancel)}
        className={cn(
          'w-24 bg-transparent px-1 py-1.5 text-right font-mono tabular-nums text-foreground outline-none',
          className,
        )}
      />
    </div>
  )
}
