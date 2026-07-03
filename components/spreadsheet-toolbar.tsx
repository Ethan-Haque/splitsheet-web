'use client'

import { ArrowLeft, Plus, Table2, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatMoney, tripTotal, type TripData } from '@/lib/expense-data'

export function SpreadsheetToolbar({
  data,
  onRename,
  onAddExpense,
  onBack,
}: {
  data: TripData
  onRename: (name: string) => void
  onAddExpense: () => void
  onBack?: () => void
}) {
  const total = tripTotal(data)

  return (
    <header className="flex flex-col gap-3 border-b border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="flex items-center gap-3">
        {onBack ? (
          <button
            onClick={onBack}
            aria-label="Back to trips"
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </button>
        ) : (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Table2 className="size-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <input
            aria-label="Trip name"
            value={data.name}
            onChange={(e) => onRename(e.target.value)}
            className="w-full truncate rounded-sm bg-transparent text-base font-semibold text-foreground outline-none focus:bg-muted focus:px-1 sm:text-lg"
          />
          <div className="mt-0.5 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5" aria-hidden />
              {data.people.length} travelers
            </span>
            <span className="inline-flex items-center gap-1">
              <Table2 className="size-3.5" aria-hidden />
              {data.expenses.length} entries
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="text-right">
          <div className="font-mono text-lg font-semibold tabular-nums text-foreground">
            {formatMoney(total, data.currency)}
          </div>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Trip total
          </div>
        </div>
        <Button onClick={onAddExpense} className="gap-1.5">
          <Plus className="size-4" aria-hidden />
          <span className="hidden sm:inline">Add expense</span>
          <span className="sm:hidden">Add</span>
        </Button>
      </div>
    </header>
  )
}
