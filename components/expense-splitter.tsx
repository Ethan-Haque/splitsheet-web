'use client'

import { useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import {
  computeBalances,
  computeSettlements,
  type Transfer,
} from '@/lib/expense-data'
import type { ColumnMapping, StatementParseResult } from '@/lib/csv-import'
import { useCurrentUser } from '@/lib/auth-store'
import { useTripPresence } from '@/lib/realtime-store'
import { useTrip } from '@/lib/trips-store'
import { SheetChromeProvider } from '@/lib/sheet-chrome'
import { useLedgerAnchor } from '@/lib/use-ledger-anchor'
import { useMediaQuery } from '@/lib/use-media-query'
import { can, roleOf } from '@/lib/permissions'
import { TripRoleProvider } from '@/lib/trip-role'
import { type TripView } from '@/lib/routes'
import { defaultCustomPayment, type Trip } from '@/lib/trips-data'
import type { SettleDialogState, SettlementValues } from '@/components/settle-up-dialog'
import type { PaymentActions } from '@/components/payment-row'
import { SpreadsheetToolbar } from '@/components/spreadsheet-toolbar'
import { OfflineBanner } from '@/components/offline-banner'
import { SheetTabs } from '@/components/sheet-tabs'
import { OverviewSheet } from '@/components/overview-sheet'
import { PersonSheet } from '@/components/person-sheet'
import { HistoryPanel, HistorySheet } from '@/components/history-sheet'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { useErrorToast } from '@/components/ui/toast'

/**
 * Code for screens most visits never open, split out of the trip page's
 * bundle. One table so the dynamic components below and the idle warm-up in
 * ExpenseSplitter load the very same chunks.
 */
const lazy = {
  csv: () => import('@/lib/csv-import'),
  importMapping: () => import('@/components/import-mapping-sheet'),
  importReview: () => import('@/components/import-review-sheet'),
  settings: () => import('@/components/trip-settings-sheet'),
  people: () => import('@/components/people-sheet'),
  settleUp: () => import('@/components/settle-up-dialog'),
}

const ImportMappingSheet = dynamic(() => lazy.importMapping().then((m) => m.ImportMappingSheet))
const ImportReviewSheet = dynamic(() => lazy.importReview().then((m) => m.ImportReviewSheet))
const TripSettingsSheet = dynamic(() => lazy.settings().then((m) => m.TripSettingsSheet))
const PeopleSheet = dynamic(() => lazy.people().then((m) => m.PeopleSheet))
const SettleUpDialog = dynamic(() => lazy.settleUp().then((m) => m.SettleUpDialog))

/**
 * Fetches every lazy chunk once the trip is on screen and the browser is idle.
 * The service worker caches /_next/static files only when they are fetched, so
 * without this a screen first opened offline would have no code to run.
 */
function useWarmLazyChunks() {
  useEffect(() => {
    const warm = () => {
      for (const load of Object.values(lazy)) load().catch(() => {})
    }
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(warm, { timeout: 5000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = setTimeout(warm, 2000)
    return () => clearTimeout(id)
  }, [])
}

/** The CSV import flow: an optional column-mapping step, then review. */
type ImportState =
  | { stage: 'mapping'; header: string[]; records: string[][]; initial: ColumnMapping }
  | { stage: 'review'; result: StatementParseResult }

export function ExpenseSplitter({
  trip,
  activePersonId,
  activeView,
  onSelectSheet,
  onOpenView,
  onCloseView,
  onBack,
}: {
  trip: Trip
  /** The open person sheet (null = Overview); owned by the route's URL. */
  activePersonId: string | null
  /** Settings/people/history, layered over the open sheet; also owned by the URL. */
  activeView: TripView | null
  onSelectSheet: (personId: string | null) => void
  onOpenView: (view: TripView) => void
  onCloseView: () => void
  onBack?: () => void
}) {
  const user = useCurrentUser()
  useWarmLazyChunks()
  const actions = useTrip(trip.id)
  const confirm = useConfirm()
  const toastError = useErrorToast()
  useTripPresence(trip.id) // announce this tab as viewing while mounted
  const [adding, setAdding] = useState(false)
  const [importState, setImportState] = useState<ImportState | null>(null)
  const [settleDialog, setSettleDialog] = useState<SettleDialogState | null>(null)
  const wide = useMediaQuery('(min-width: 80rem)')

  // Recomputed from every trip update, so a role change pushed over realtime
  // re-gates the whole sheet at once.
  const role = roleOf(trip.people, user.id)
  const balances = useMemo(() => computeBalances(trip), [trip])
  const transfers = useMemo(
    () => computeSettlements(trip, balances),
    [trip, balances],
  )

  // Changes on any sheet/view swap, so the anchor knows a switch happened.
  const viewKey =
    importState?.stage ??
    activeView ??
    (activePersonId ? `p:${activePersonId}` : 'overview')
  const { mainRef, capture } = useLedgerAnchor(viewKey)

  function selectSheet(personId: string | null) {
    capture() // pin the reading row before the DOM swaps
    onSelectSheet(personId)
    if (personId !== null) {
      setAdding(false)
      setImportState(null)
    }
  }

  function startAdd() {
    onSelectSheet(null)
    setImportState(null)
    setAdding(true)
  }

  // Opening a view leaves the sheet in the URL underneath it, so Back returns
  // to the sheet the user was reading rather than to the dashboard.
  function startManagePeople() {
    setImportState(null)
    setAdding(false)
    onOpenView('people')
  }

  function startTripSettings() {
    setImportState(null)
    setAdding(false)
    onOpenView('settings')
  }

  function startHistory() {
    setImportState(null)
    setAdding(false)
    onOpenView('history')
  }

  // The toolbar arrow steps back one layer: an open import or view closes
  // first, and only the bare trip leaves for the dashboard.
  const layerOpen = importState !== null || activeView !== null
  function toolbarBack() {
    if (importState) setImportState(null)
    else if (activeView) onCloseView()
    else onBack?.()
  }

  async function handleImportFile(file: File) {
    const [text, { detectMapping, parseCsv, parseWithMapping, suggestMapping }] =
      await Promise.all([file.text(), lazy.csv()])
    const records = parseCsv(text)
    if (records.length === 0) {
      setImportState({
        stage: 'review',
        result: { ok: false, error: 'The file is empty.' },
      })
    } else {
      const [header, ...rows] = records as [string[], ...string[][]]
      const detected = detectMapping(header)
      setImportState(
        detected
          ? { stage: 'review', result: parseWithMapping(rows, detected) }
          : { stage: 'mapping', header, records: rows, initial: suggestMapping(header, rows) },
      )
    }
    onSelectSheet(null) // also clears an open view, which the import replaces
    setAdding(false)
  }

  const activePerson = activePersonId
    ? trip.people.find((p) => p.id === activePersonId)
    : undefined

  /** Fire-and-forget a store mutation, surfacing API failures. */
  function run(mutation: Promise<void>) {
    mutation.catch(toastError)
  }

  async function deleteExpense(id: string) {
    const ok = await confirm({
      title: 'Delete this expense?',
      description: 'This removes it for everyone on the trip.',
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (ok) run(actions.deleteExpense(id))
  }

  async function deleteSettlement(id: string) {
    const ok = await confirm({
      title: 'Delete this payment?',
      description: 'Balances go back to counting it as unpaid, for everyone on the trip.',
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (ok) run(actions.deleteSettlement(id))
  }

  async function disputeSettlement(id: string) {
    const ok = await confirm({
      title: 'Mark this payment as not received?',
      description:
        'It stops counting toward balances until it is fixed or you confirm it.',
      confirmLabel: 'Not received',
    })
    if (ok) run(actions.disputeSettlement(id))
  }

  const paymentActions: PaymentActions = {
    onEdit: (s) => setSettleDialog({ mode: 'edit', settlement: s }),
    onDelete: (id) => void deleteSettlement(id),
    onConfirm: (id) => run(actions.confirmSettlement(id)),
    onDispute: (id) => void disputeSettlement(id),
  }

  /** Opens the payment dialog prefilled from a suggested transfer. */
  function recordSettlement(t: Transfer) {
    setSettleDialog({ mode: 'plan', transfer: t })
  }

  function recordCustomPayment() {
    setSettleDialog({ mode: 'custom', ...defaultCustomPayment(trip, user.id, transfers) })
  }

  async function submitSettlement(values: SettlementValues) {
    if (settleDialog?.mode === 'edit') {
      await actions.updateSettlement(settleDialog.settlement.id, values)
    } else {
      await actions.addSettlement(values)
    }
    setSettleDialog(null)
  }

  return (
    // Above <main> and above the sheet swap below it, so the sticky chrome's
    // scroll state survives a tab switch. TripScreen keys this component by
    // trip.id, so opening a different trip resets it.
    <SheetChromeProvider>
      <TripRoleProvider value={role}>
        <div className="flex h-dvh flex-col bg-background">
          <SpreadsheetToolbar
            tripId={trip.id}
            data={trip}
            onRename={actions.rename}
            onAddExpense={startAdd}
            onImportFile={handleImportFile}
            onManagePeople={startManagePeople}
            onTripSettings={startTripSettings}
            onHistory={startHistory}
            onBack={onBack && toolbarBack}
            backLabel={layerOpen ? 'Back to trip' : 'Back to trips'}
          />
          <OfflineBanner tripId={trip.id} />

          {/* Named for the sheet cross-fade, and named *here* rather than on the
              sheet inside: a snapshot ignores its ancestors' clipping but honours
              its own, so this scroll container captures the visible area, where the
              sheet would capture its whole scroll height and spill over the toolbar
              and tab bar. Confining the pair to this box is also what stops those
              two — identical across a switch — from ghosting over themselves. */}
          <main
            ref={mainRef}
            className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] [view-transition-name:main-sheet]"
          >
            {/* Shares the toolbar's centred column, like the dashboard's sidebar. */}
            <div className="mx-auto flex w-full max-w-6xl items-start">
              <div className="min-w-0 flex-1">
                {importState?.stage === 'mapping' ? (
                  <ImportMappingSheet
                    data={trip}
                    header={importState.header}
                    records={importState.records}
                    initial={importState.initial}
                    onContinue={async (mapping: ColumnMapping) => {
                      // Already loaded by handleImportFile: resolves at once.
                      const { parseWithMapping } = await lazy.csv()
                      setImportState({
                        stage: 'review',
                        result: parseWithMapping(importState.records, mapping),
                      })
                    }}
                    onCancel={() => setImportState(null)}
                  />
                ) : importState?.stage === 'review' ? (
                  <ImportReviewSheet
                    data={trip}
                    result={importState.result}
                    onConfirm={async (expenses) => {
                      try {
                        await actions.addExpenses(expenses)
                        setImportState(null)
                      } catch (err) {
                        toastError(err)
                      }
                    }}
                    onCancel={() => setImportState(null)}
                  />
                ) : activeView === 'settings' && can(role, 'manage') ? (
                  <TripSettingsSheet
                    data={trip}
                    canDelete={can(role, 'manage')}
                    onSave={actions.update}
                    onDelete={async () => {
                      await actions.deleteTrip()
                      onBack?.() // the route no longer has a trip to show
                    }}
                    onClose={onCloseView}
                  />
                ) : activeView === 'people' ? (
                  <PeopleSheet
                    tripId={trip.id}
                    data={trip}
                    onAddMember={actions.addMember}
                    onRemoveMember={actions.removeMember}
                    onSetRole={actions.setMemberRole}
                    onClose={onCloseView}
                  />
                ) : activeView === 'history' ? (
                  <HistorySheet
                    data={trip}
                    onRevert={actions.revertChange}
                    onRestore={actions.restoreTo}
                    onClose={onCloseView}
                  />
                ) : activePerson ? (
                  <PersonSheet
                    tripId={trip.id}
                    data={trip}
                    person={activePerson}
                    balances={balances}
                    transfers={transfers}
                    onAddCharge={(c) => run(actions.addCharge(c))}
                    onDeleteCharge={(id) => run(actions.deleteCharge(id))}
                    onRecordSettlement={recordSettlement}
                    paymentActions={paymentActions}
                  />
                ) : (
                  <OverviewSheet
                    tripId={trip.id}
                    data={trip}
                    balances={balances}
                    transfers={transfers}
                    budget={trip.budget}
                    categoryBudgets={trip.categoryBudgets}
                    startDate={trip.startDate}
                    endDate={trip.endDate}
                    onRecordSettlement={recordSettlement}
                    onRecordCustomPayment={recordCustomPayment}
                    paymentActions={paymentActions}
                    adding={adding}
                    onAdd={async (e) => {
                      try {
                        await actions.addExpense(e)
                        setAdding(false)
                      } catch (err) {
                        toastError(err)
                      }
                    }}
                    onCancelAdd={() => setAdding(false)}
                    onUpdate={(e) => {
                      const { id, ...body } = e
                      run(actions.updateExpense(id, body))
                    }}
                    onDelete={(id) => void deleteExpense(id)}
                  />
                )}
              </div>

              {/* xl, not lg: the ledger's wide columns switch on at lg and need the room.
                  Mounted only when shown, so narrow screens skip its fetches. Sticky so
                  it stays in view while the sheet scrolls; the max height (toolbar and
                  tab bar subtracted) lets a long list scroll on its own instead. */}
              {wide && !importState && activeView !== 'history' && (
                <HistoryPanel
                  data={trip}
                  onOpenHistory={startHistory}
                  className="sticky top-0 max-h-[calc(100dvh-7rem)] w-80 shrink-0 overflow-y-auto pr-6 pb-6 pl-4"
                />
              )}
            </div>
          </main>

          <SheetTabs
            data={trip}
            balances={balances}
            activePersonId={activePersonId}
            onSelect={selectSheet}
          />

          {settleDialog && (
            <SettleUpDialog
              data={trip}
              state={settleDialog}
              onClose={() => setSettleDialog(null)}
              onSubmit={submitSettlement}
            />
          )}
        </div>
      </TripRoleProvider>
    </SheetChromeProvider>
  )
}
