'use client'

import { useRef } from 'react'
import {
  ArrowLeft,
  Download,
  Eye,
  History,
  Plus,
  Settings2,
  Table2,
  Upload,
  Users,
} from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  buildLedgerCsv,
  buildSettleUpCsv,
  downloadCsv,
  exportFileName,
} from '@/lib/csv-export'
import { PresenceAvatars } from '@/components/presence-avatars'
import { formatMoney, tripTotal, type TripData } from '@/lib/expense-data'
import { useCan } from '@/lib/trip-role'

export function SpreadsheetToolbar({
  tripId,
  data,
  onRename,
  onAddExpense,
  onImportFile,
  onManagePeople,
  onTripSettings,
  onHistory,
  onBack,
}: {
  tripId: string
  data: TripData
  onRename: (name: string) => void
  onAddExpense: () => void
  onImportFile: (file: File) => void
  onManagePeople: () => void
  onTripSettings: () => void
  onHistory: () => void
  onBack?: () => void
}) {
  const canEdit = useCan('edit')
  const canManage = useCan('manage')
  const total = tripTotal(data)
  const fileRef = useRef<HTMLInputElement>(null)
  const exportMenu = useRef<HTMLDetailsElement>(null)

  function exportCsv(kind: 'ledger' | 'settle-up') {
    if (exportMenu.current) exportMenu.current.open = false
    const text = kind === 'ledger' ? buildLedgerCsv(data) : buildSettleUpCsv(data)
    downloadCsv(exportFileName(data.name, kind), text)
  }

  return (
    <header className="overflow-hidden border-b border-border bg-card [scrollbar-gutter:stable]">
      {/* Stacked below sm. The action group is shrink-0 and costs more than a
          phone is wide, so on one row the trip name — the only flexible child —
          absorbs the whole deficit and truncates to nothing. Giving the name its
          own row buys it the full width; the buttons already fit on theirs. */}
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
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
              readOnly={!canManage}
              onChange={(e) => onRename(e.target.value)}
              className={cn(
                'w-full truncate rounded-sm bg-transparent text-base font-semibold text-foreground outline-none sm:text-lg',
                canManage && 'focus:bg-muted focus:px-1',
              )}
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
              {!canEdit && (
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">
                  <Eye className="size-3.5" aria-hidden />
                  View only
                </span>
              )}
            </div>
          </div>
        </div>

        {/* justify-between below sm so presence anchors the left of its own row
            and the buttons spread across the rest; gap-4 only once the row has
            to share its width with the trip name again. */}
        <div className="flex shrink-0 items-center justify-between gap-1.5 sm:justify-end sm:gap-4">
          <PresenceAvatars tripId={tripId} data={data} />
          {/* Total lives in the overview footer on phones */}
          <div className="hidden text-right sm:block">
            <div className="font-mono text-lg font-semibold tabular-nums text-foreground">
              {formatMoney(total, data.currencyCode)}
            </div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Trip total
            </div>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onImportFile(file)
              // Allow re-selecting the same file later.
              e.target.value = ''
            }}
          />
          {canManage && (
            <Button
              variant="outline"
              onClick={onTripSettings}
              className="gap-1.5"
              aria-label="Trip settings"
            >
              <Settings2 className="size-4" aria-hidden />
              <span className="hidden lg:inline">Settings</span>
            </Button>
          )}
          <Button
            variant="outline"
            onClick={onHistory}
            className="gap-1.5"
            aria-label="Version history"
          >
            <History className="size-4" aria-hidden />
            <span className="hidden lg:inline">History</span>
          </Button>
          <Button
            variant="outline"
            onClick={onManagePeople}
            className="gap-1.5"
            aria-label="Manage people"
          >
            <Users className="size-4" aria-hidden />
            <span className="hidden sm:inline">People</span>
          </Button>
          {canEdit && (
            <Button
              variant="outline"
              onClick={() => fileRef.current?.click()}
              className="gap-1.5"
              aria-label="Import statement CSV"
            >
              <Upload className="size-4" aria-hidden />
              <span className="hidden sm:inline">Import</span>
            </Button>
          )}
          <details ref={exportMenu} className="relative">
            <summary
              className={cn(
                buttonVariants({ variant: 'outline' }),
                'list-none gap-1.5 [&::-webkit-details-marker]:hidden',
              )}
              aria-label="Export CSV"
            >
              <Download className="size-4" aria-hidden />
              <span className="hidden lg:inline">Export</span>
            </summary>
            <div className="absolute right-0 z-20 mt-1 flex w-44 flex-col rounded-md border border-border bg-card p-1 shadow-lg">
              <button
                onClick={() => exportCsv('ledger')}
                className="rounded px-2 py-1.5 text-left text-sm text-foreground hover:bg-muted"
              >
                Ledger CSV
              </button>
              <button
                onClick={() => exportCsv('settle-up')}
                className="rounded px-2 py-1.5 text-left text-sm text-foreground hover:bg-muted"
              >
                Settle-up CSV
              </button>
            </div>
          </details>
          {canEdit && (
            <Button onClick={onAddExpense} className="gap-1.5">
              <Plus className="size-4" aria-hidden />
              <span className="hidden sm:inline">Add expense</span>
              <span className="sm:hidden">Add</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
