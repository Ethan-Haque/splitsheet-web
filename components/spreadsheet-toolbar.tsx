'use client'

import { useRef } from 'react'
import {
  ArrowLeft,
  Download,
  Eye,
  History,
  MapPin,
  MoreHorizontal,
  Plus,
  Settings2,
  Table2,
  Upload,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  buildLedgerCsv,
  buildSettleUpCsv,
  downloadCsv,
  exportFileName,
} from '@/lib/csv-export'
import { PresenceAvatars } from '@/components/presence-avatars'
import { formatMoney, tripTotal } from '@/lib/expense-data'
import { formatRange, type Trip } from '@/lib/trips-data'
import { useCan } from '@/lib/trip-role'

const MENU_ID = 'trip-actions-menu'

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
  backLabel = 'Back to trips',
}: {
  tripId: string
  data: Trip
  onRename: (name: string) => void
  onAddExpense: () => void
  onImportFile: (file: File) => void
  onManagePeople: () => void
  onTripSettings: () => void
  onHistory: () => void
  onBack?: () => void
  backLabel?: string
}) {
  const canEdit = useCan('edit')
  const canManage = useCan('manage')
  const total = tripTotal(data)
  const fileRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  function exportCsv(kind: 'ledger' | 'settle-up') {
    const text = kind === 'ledger' ? buildLedgerCsv(data) : buildSettleUpCsv(data)
    downloadCsv(exportFileName(data.name, kind), text)
  }

  return (
    // overflow-hidden is what lets [scrollbar-gutter:stable] apply, which keeps
    // this centred column lined up with <main>'s below. The action menu is a
    // popover, so it renders in the top layer and the clip cannot cut it off.
    <header className="overflow-hidden border-b border-border bg-card [scrollbar-gutter:stable]">
      {/* The trip's own cover, carried over from its dashboard card. */}
      <div className={cn('h-1 w-full', data.cover)} aria-hidden />

      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-2.5 sm:px-6">
        {onBack ? (
          <button
            onClick={onBack}
            aria-label={backLabel}
            title={backLabel}
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-md text-white shadow-sm ring-1 ring-black/5 transition-opacity hover:opacity-90',
              data.cover,
            )}
          >
            <ArrowLeft className="size-5 drop-shadow-sm" aria-hidden />
          </button>
        ) : (
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-md text-white',
              data.cover,
            )}
          >
            <Table2 className="size-5" aria-hidden />
          </span>
        )}

        <div className="min-w-0 flex-1">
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
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            {data.location && (
              <>
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{data.location}</span>
                </span>
                <span aria-hidden>·</span>
              </>
            )}
            <span className="shrink-0 whitespace-nowrap">
              {formatRange(data.startDate, data.endDate)}
            </span>
            <span className="hidden sm:inline" aria-hidden>
              ·
            </span>
            <span className="hidden shrink-0 whitespace-nowrap sm:inline">
              {data.people.length} travelers
            </span>
            {!canEdit && (
              <span className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">
                <Eye className="size-3.5" aria-hidden />
                View only
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <div className="hidden sm:block">
            <PresenceAvatars tripId={tripId} data={data} />
          </div>
          <div className="hidden text-right md:block">
            <div className="font-mono text-lg font-semibold tabular-nums text-foreground">
              {formatMoney(total, data.currencyCode)}
            </div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Trip total
            </div>
          </div>
          <Button
            variant="outline"
            onClick={onManagePeople}
            className="hidden gap-1.5 sm:inline-flex"
            aria-label="Manage people"
          >
            <Users className="size-4" aria-hidden />
            <span className="hidden lg:inline">People</span>
          </Button>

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
          <Button
            ref={triggerRef}
            variant="outline"
            popoverTarget={MENU_ID}
            aria-label="More actions"
            className="w-8 px-0"
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </Button>
          <div
            ref={menuRef}
            id={MENU_ID}
            popover="auto"
            role="menu"
            aria-label="Trip actions"
            // A popover is fixed to the viewport, so it is placed under its
            // trigger each time it opens rather than by layout.
            onBeforeToggle={(e) => {
              const trigger = triggerRef.current
              const menu = menuRef.current
              if (e.newState !== 'open' || !trigger || !menu) return
              const r = trigger.getBoundingClientRect()
              menu.style.top = `${r.bottom + 4}px`
              menu.style.right = `${window.innerWidth - r.right}px`
            }}
            className="fixed inset-auto m-0 w-52 flex-col rounded-md border border-border bg-card p-1 text-foreground shadow-lg open:flex [&:popover-open]:flex"
          >
            <MenuItem icon={Users} className="sm:hidden" onClick={onManagePeople}>
              People
            </MenuItem>
            {canManage && (
              <MenuItem icon={Settings2} onClick={onTripSettings}>
                Trip settings
              </MenuItem>
            )}
            <MenuItem icon={History} onClick={onHistory}>
              Version history
            </MenuItem>
            {canEdit && (
              <MenuItem icon={Upload} onClick={() => fileRef.current?.click()}>
                Import statement CSV
              </MenuItem>
            )}
            <div className="my-1 h-px bg-border" role="separator" />
            <MenuItem icon={Download} onClick={() => exportCsv('ledger')}>
              Export ledger CSV
            </MenuItem>
            <MenuItem icon={Download} onClick={() => exportCsv('settle-up')}>
              Export settle-up CSV
            </MenuItem>
          </div>

          {canEdit && (
            <Button onClick={onAddExpense} className="gap-1.5" aria-label="Add expense">
              <Plus className="size-4" aria-hidden />
              <span className="hidden sm:inline">Add expense</span>
              <span className="sm:hidden" aria-hidden>
                Add
              </span>
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}

function MenuItem({
  icon: Icon,
  className,
  onClick,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>
  className?: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={(e) => {
        // Close first, so an action that opens a dialog or file picker is not
        // layered under the menu.
        e.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
        onClick()
      }}
      className={cn(
        'flex items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none',
        className,
      )}
    >
      <Icon className="size-4 text-muted-foreground" />
      {children}
    </button>
  )
}
