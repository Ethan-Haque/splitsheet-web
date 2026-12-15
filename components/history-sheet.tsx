'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, History, RotateCcw, Undo2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api, ApiError, type HistoryItem } from '@/lib/api'
import { formatMoney, type ChartColor } from '@/lib/expense-data'
import { activityLine, describeChange, type ChangeSummary } from '@/lib/history'
import { useSheetChrome } from '@/lib/sheet-chrome'
import { useCan } from '@/lib/trip-role'
import type { Trip } from '@/lib/trips-data'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useErrorToast } from '@/components/ui/toast'
import { LedgerCard, SheetHeader } from '@/components/ledger'
import { CHART_BG } from '@/components/person-avatar'
import { ActivityRow } from '@/components/activity-row'

/** Changes listed per entry before the rest fold into "and N more". */
const SHOWN_CHANGES = 12

/** Entries the desktop side panel shows before pointing at the full view. */
const PANEL_ITEMS = 8

/** Quiet period before refetching, so a burst of trip updates costs one request. */
const REFRESH_DEBOUNCE_MS = 300

/** A trip's history, newest first. `items` is null until the first page lands. */
function useTripHistory(trip: Trip) {
  const tripId = trip.id
  const toastError = useErrorToast()
  // One state so a refresh can merge pages and keep `hasMore` in step.
  const [list, setList] = useState<{
    items: HistoryItem[]
    hasMore: boolean
  } | null>(null)
  const [memberNames, setMemberNames] = useState<Record<string, string>>({})
  const [loadingMore, setLoadingMore] = useState(false)
  const items = list?.items ?? null

  // Older pages already loaded are kept below the fresh first page.
  const refresh = useCallback(() => {
    api
      .listHistory(tripId)
      .then((page) => {
        setMemberNames((prev) => ({ ...prev, ...page.memberNames }))
        setList((prev) => {
          if (!prev || !page.hasMore) return { items: page.items, hasMore: page.hasMore }
          const oldestFresh = page.items[page.items.length - 1]?.id
          const cut = prev.items.findIndex((i) => i.id === oldestFresh)
          if (cut < 0) return { items: page.items, hasMore: true }
          return {
            items: [...page.items, ...prev.items.slice(cut + 1)],
            hasMore: prev.hasMore,
          }
        })
      })
      .catch(toastError)
  }, [tripId, toastError])

  // Keyed on the trip object, not `updatedAt`: local edits and realtime events
  // patch rows in place and leave `updatedAt` as it was.
  useEffect(() => {
    const timer = setTimeout(refresh, REFRESH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [refresh, trip])

  async function loadMore() {
    const last = items?.[items.length - 1]
    if (!last || loadingMore) return
    setLoadingMore(true)
    try {
      const page = await api.listHistory(tripId, { before: last.id })
      setMemberNames((prev) => ({ ...prev, ...page.memberNames }))
      setList((prev) => ({
        items: [...(prev?.items ?? []), ...page.items],
        hasMore: page.hasMore,
      }))
    } catch (err) {
      toastError(err)
    } finally {
      setLoadingMore(false)
    }
  }

  return {
    items,
    hasMore: list?.hasMore ?? false,
    memberNames,
    loadingMore,
    loadMore,
  }
}

/** Read-only recent changes beside the sheet on wide screens; undo and
    restore stay in the full view it links to. */
export function HistoryPanel({
  data,
  onOpenHistory,
  className,
}: {
  data: Trip
  onOpenHistory: () => void
  className?: string
}) {
  const { items } = useTripHistory(data)
  // Moves with the sheet header's fold, so scrolling the sheet reads as one
  // page: the panel rises to meet the folded bar and its card lifts the same way.
  const { compact } = useSheetChrome()
  return (
    <aside
      aria-label="Recent changes"
      data-compact={compact ? '' : undefined}
      className={cn(
        'group/panel pt-10 transition-[padding] duration-200 data-compact:pt-4 motion-reduce:transition-none',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Recent changes
        </h2>
        <button
          type="button"
          onClick={onOpenHistory}
          className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none"
        >
          See full history
        </button>
      </div>
      <ol className="mt-4 overflow-hidden rounded-lg border border-border bg-card transition-shadow duration-200 group-data-compact/panel:shadow-md motion-reduce:transition-none">
        {items === null ? (
          Array.from({ length: expectedPanelRows(data) }, (_, i) => <ActivityRowSkeleton key={i} />)
        ) : items.length === 0 ? (
          <li className="px-3 py-3 text-sm text-muted-foreground">No changes yet.</li>
        ) : (
          items
            .slice(0, PANEL_ITEMS)
            .map((item) => (
              <ActivityRow
                key={item.id}
                item={item}
                currencyCode={data.currencyCode}
                subtitle={formatWhen(item.createdAt)}
              />
            ))
        )}
      </ol>
    </aside>
  )
}

/** Rows the panel will likely show: every live row was added once, plus the
    trip's creation. Imports fold many rows into one entry, so this can run
    high, but most trips fill the panel either way. */
function expectedPanelRows(trip: Trip): number {
  const rows = trip.expenses.length + trip.charges.length + trip.settlements.length
  return Math.min(PANEL_ITEMS, 1 + rows)
}

/** Placeholder with ActivityRow's exact box: a small avatar beside a line of
    text and a timestamp, so the card keeps its height when entries land. */
function ActivityRowSkeleton() {
  return (
    <li className="flex items-start gap-3 border-b border-border px-3 py-3 last:border-b-0">
      <Skeleton className="size-5 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1">
        <div className="flex h-[1lh] items-center text-sm leading-snug">
          <Skeleton className="h-3 w-3/4" />
        </div>
        <div className="mt-0.5 flex h-[1lh] items-center text-xs">
          <Skeleton className="h-2.5 w-16" />
        </div>
      </div>
    </li>
  )
}

export function HistorySheet({
  data,
  onRevert,
  onRestore,
  onClose,
}: {
  data: Trip
  onRevert: (activityId: string) => Promise<void>
  onRestore: (activityId: string, position?: 'after' | 'before') => Promise<void>
  onClose: () => void
}) {
  const canManage = useCan('manage')
  const confirm = useConfirm()
  const toastError = useErrorToast()
  const { items, hasMore, memberNames, loadingMore, loadMore } = useTripHistory(data)
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  // The entry briefly highlighted after jumping to it from an undo or restore.
  const [flash, setFlash] = useState<string | null>(null)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(flashTimer.current), [])

  const ctx = useMemo(
    () => ({
      currencyCode: data.currencyCode,
      names: {
        ...memberNames,
        ...Object.fromEntries(data.people.map((p) => [p.id, p.name])),
      },
    }),
    [data.currencyCode, data.people, memberNames],
  )

  async function act(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  async function undo(item: HistoryItem) {
    const ok = await confirm({
      title: 'Undo this change?',
      description:
        'The rows it touched go back to how they were. The undo is recorded here too, so you can reverse it.',
      confirmLabel: 'Undo',
    })
    if (!ok) return
    await act(async () => {
      try {
        await onRevert(item.id)
      } catch (err) {
        if (!(err instanceof ApiError && err.fields?.history === 'changed_since')) {
          toastError(err)
          return
        }
        const restore = await confirm({
          title: 'This change can’t be undone on its own',
          description:
            'Something it touched was edited again later. You can restore the whole sheet to just before it instead, which also rolls back everything after it. That is recorded too, so you can reverse it.',
          confirmLabel: 'Restore to before it',
          destructive: true,
        })
        if (restore) await onRestore(item.id, 'before').catch(toastError)
      }
    })
  }

  async function restore(item: HistoryItem) {
    const ok = await confirm({
      title: 'Restore the sheet to this point?',
      description: `Every change after ${formatTime(item.createdAt)} on ${formatDay(item.createdAt)} is rolled back. People with an account keep their access. The restore is recorded here, so you can reverse it.`,
      confirmLabel: 'Restore',
      destructive: true,
    })
    if (ok) await act(() => onRestore(item.id).catch(toastError))
  }

  const loaded = useMemo(() => new Set((items ?? []).map((i) => i.id)), [items])

  /** Scrolls to an entry on the loaded pages and highlights it for a moment. */
  function jumpTo(id: string) {
    document
      .getElementById(`history-${id}`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    setFlash(id)
    clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlash(null), 1600)
  }

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const days = useMemo(() => groupByDay(items ?? []), [items])

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <SheetHeader
        leading={<History className="size-5 text-muted-foreground" aria-hidden />}
        title="History"
        subtitle={
          canManage
            ? 'Every change to this sheet. Undo one change, or restore the sheet to any earlier point.'
            : 'Every change to this sheet. Only the trip owner can roll changes back.'
        }
      />

      {items === null ? (
        <LedgerCard>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0"
            >
              <Skeleton className="size-6 rounded-full" />
              <Skeleton className="h-4 w-64" />
            </div>
          ))}
        </LedgerCard>
      ) : items.length === 0 ? (
        <LedgerCard>
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">No changes yet.</p>
        </LedgerCard>
      ) : (
        days.map(({ day, entries }) => (
          <section key={day} className="mb-6">
            <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {day}
            </h3>
            <LedgerCard>
              <ol>
                {entries.map((item) => {
                  const { action, detail } = activityLine(item)
                  // An undo reads best with the amount of what it undid.
                  const amount =
                    item.amount ?? (item.type === 'history.reverted' ? item.of?.amount : undefined)
                  const open = expanded.has(item.id)
                  // Restoring to the newest entry would change nothing.
                  const isLatest = item.id === items[0]?.id
                  return (
                    <li
                      key={item.id}
                      id={`history-${item.id}`}
                      className={cn(
                        'border-b border-border transition-colors duration-500 last:border-b-0',
                        flash === item.id && 'bg-primary/10',
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5 text-sm sm:px-4">
                        <span
                          className={cn(
                            'inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white',
                            item.actorColor
                              ? CHART_BG[item.actorColor as ChartColor]
                              : 'bg-muted-foreground',
                          )}
                          aria-hidden
                        >
                          {item.actorName.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              'text-foreground',
                              // Still listed, but no longer in effect.
                              item.superseded &&
                                'text-muted-foreground [&_*]:text-muted-foreground',
                            )}
                          >
                            <span className="font-medium">{item.actorName}</span>{' '}
                            <span className="text-muted-foreground">{action}</span>
                            {detail && <> {detail}</>}
                            {amount !== undefined && (
                              <span className="ml-2 font-mono text-xs tabular-nums text-muted-foreground">
                                {formatMoney(amount, data.currencyCode)}
                              </span>
                            )}
                            {item.refId && item.of && loaded.has(item.refId) && (
                              <button
                                type="button"
                                onClick={() => jumpTo(item.refId!)}
                                className="ml-2 text-xs text-primary underline-offset-2 hover:underline"
                              >
                                Show
                              </button>
                            )}
                          </p>
                          {item.superseded && (
                            <SupersededNote
                              superseded={item.superseded}
                              onShow={
                                loaded.has(item.superseded.byActivityId)
                                  ? () => jumpTo(item.superseded!.byActivityId)
                                  : undefined
                              }
                            />
                          )}
                        </div>
                        <time
                          dateTime={item.createdAt}
                          className="shrink-0 font-mono text-xs text-muted-foreground"
                        >
                          {formatTime(item.createdAt)}
                        </time>
                        <div className="flex shrink-0 items-center gap-1">
                          {item.changes.length > 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => toggle(item.id)}
                              aria-expanded={open}
                              className="gap-1 text-xs"
                            >
                              {open ? (
                                <ChevronDown className="size-3.5" aria-hidden />
                              ) : (
                                <ChevronRight className="size-3.5" aria-hidden />
                              )}
                              Details
                            </Button>
                          )}
                          {canManage && item.revertible && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() => void undo(item)}
                              className="gap-1 text-xs"
                              aria-label={`Undo: ${item.actorName} ${action} ${detail}`.trim()}
                            >
                              <Undo2 className="size-3.5" aria-hidden />
                              Undo
                            </Button>
                          )}
                          {canManage && item.restorable && !isLatest && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() => void restore(item)}
                              className="gap-1 text-xs"
                              title="Put the whole sheet back as it was right after this"
                            >
                              <RotateCcw className="size-3.5" aria-hidden />
                              Restore to here
                            </Button>
                          )}
                        </div>
                      </div>
                      {open && (
                        <ChangeList summaries={item.changes.map((c) => describeChange(c, ctx))} />
                      )}
                    </li>
                  )
                })}
              </ol>
            </LedgerCard>
          </section>
        ))
      )}

      <div className="mt-4 flex items-center justify-between">
        {hasMore ? (
          <Button
            variant="outline"
            size="sm"
            disabled={loadingMore}
            onClick={() => void loadMore()}
          >
            {loadingMore ? 'Loading…' : 'Load older'}
          </Button>
        ) : (
          <span />
        )}
        <Button variant="ghost" size="sm" onClick={onClose} className="gap-1">
          <X className="size-4" aria-hidden />
          Close
        </Button>
      </div>
    </div>
  )
}

function SupersededNote({
  superseded,
  onShow,
}: {
  superseded: NonNullable<HistoryItem['superseded']>
  /** Present when the undo or restore that did it is on a loaded page. */
  onShow?: () => void
}) {
  const text =
    superseded.kind === 'undone'
      ? `Undone by ${superseded.actorName}`
      : `Rolled back by ${superseded.actorName}’s restore`
  const label = `${text} · ${formatTime(superseded.createdAt)}`
  return (
    <div className="mt-1">
      {onShow ? (
        <button type="button" onClick={onShow} title="Show that entry">
          <Badge className="hover:bg-muted">{label}</Badge>
        </button>
      ) : (
        <Badge>{label}</Badge>
      )}
    </div>
  )
}

function ChangeList({ summaries }: { summaries: ChangeSummary[] }) {
  const shown = summaries.slice(0, SHOWN_CHANGES)
  return (
    <ul className="space-y-2 border-t border-border bg-muted/40 px-3 py-3 text-xs sm:px-4 sm:pl-13">
      {shown.map((s, i) => (
        <li key={i}>
          <div className="flex items-center gap-2">
            <Badge highlight={s.kind === 'added'}>{s.kind}</Badge>
            <span className="font-medium text-foreground">{s.title}</span>
          </div>
          {s.fields.length > 0 && (
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 pl-1">
              {s.fields.map((f) => (
                <div key={f.label} className="contents">
                  <dt className="text-muted-foreground">{f.label}</dt>
                  <dd className="text-foreground">
                    {f.from !== null && (
                      <span className={cn(f.to !== null && 'text-muted-foreground line-through')}>
                        {f.from}
                      </span>
                    )}
                    {f.from !== null && f.to !== null && <span aria-label="changed to"> → </span>}
                    {f.to !== null && <span>{f.to}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
      {summaries.length > shown.length && (
        <li className="text-muted-foreground">and {summaries.length - shown.length} more</li>
      )}
    </ul>
  )
}

/* Pinned to en-US like the rest of the app's dates. Rendered only after the
   client fetch, so there is no server markup to disagree with. */
function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** "5:38 PM" today, "Dec 3, 5:38 PM" earlier: short enough for one line in the panel. */
function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (date.toDateString() === new Date().toDateString()) return formatTime(iso)
  const day = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
  return `${day}, ${formatTime(iso)}`
}

function groupByDay(items: HistoryItem[]): { day: string; entries: HistoryItem[] }[] {
  const days: { day: string; entries: HistoryItem[] }[] = []
  for (const item of items) {
    const day = formatDay(item.createdAt)
    const last = days[days.length - 1]
    if (last?.day === day) last.entries.push(item)
    else days.push({ day, entries: [item] })
  }
  return days
}
