'use client'

import { useMemo, useState } from 'react'
import {
  computeBalances,
  computeSettlements,
  uid,
  type Transfer,
} from '@/lib/expense-data'
import { parseStatement, type StatementParseResult } from '@/lib/csv-import'
import { useCurrentUser } from '@/lib/auth-store'
import { useTrip } from '@/lib/trips-store'
import type { Trip } from '@/lib/trips-data'
import { SpreadsheetToolbar } from '@/components/spreadsheet-toolbar'
import { SheetTabs } from '@/components/sheet-tabs'
import { OverviewSheet } from '@/components/overview-sheet'
import { PeopleSheet } from '@/components/people-sheet'
import { PersonSheet } from '@/components/person-sheet'
import { ImportReviewSheet } from '@/components/import-review-sheet'
import { TripSettingsSheet } from '@/components/trip-settings-sheet'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { useErrorToast } from '@/components/ui/toast'

export function ExpenseSplitter({
  trip,
  onBack,
}: {
  trip: Trip
  onBack?: () => void
}) {
  const user = useCurrentUser()
  const actions = useTrip(trip.id)
  const confirm = useConfirm()
  const toastError = useErrorToast()
  const [activePersonId, setActivePersonId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [managingPeople, setManagingPeople] = useState(false)
  const [managingTrip, setManagingTrip] = useState(false)
  const [importReview, setImportReview] =
    useState<StatementParseResult | null>(null)

  const balances = useMemo(() => computeBalances(trip), [trip])
  const transfers = useMemo(
    () => computeSettlements(trip, balances),
    [trip, balances],
  )

  function selectSheet(personId: string | null) {
    setActivePersonId(personId)
    if (personId !== null) {
      setAdding(false)
      setImportReview(null)
      setManagingPeople(false)
      setManagingTrip(false)
    }
  }

  function startAdd() {
    setActivePersonId(null)
    setImportReview(null)
    setManagingPeople(false)
    setManagingTrip(false)
    setAdding(true)
  }

  function startManagePeople() {
    setActivePersonId(null)
    setImportReview(null)
    setAdding(false)
    setManagingTrip(false)
    setManagingPeople(true)
  }

  function startTripSettings() {
    setActivePersonId(null)
    setImportReview(null)
    setAdding(false)
    setManagingPeople(false)
    setManagingTrip(true)
  }

  async function handleImportFile(file: File) {
    setImportReview(parseStatement(await file.text()))
    setActivePersonId(null)
    setAdding(false)
    setManagingPeople(false)
    setManagingTrip(false)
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

  /** Records a suggested settle-up transfer as an actual payment. */
  function recordSettlement(t: Transfer) {
    run(
      actions.addSettlement({
        id: uid('s'),
        from: t.from,
        to: t.to,
        date: new Date().toISOString().slice(0, 10),
        note: '',
        amount: t.amount,
      }),
    )
  }

  return (
    <div className="flex h-dvh flex-col bg-background">
      <SpreadsheetToolbar
        data={trip}
        onRename={actions.rename}
        onAddExpense={startAdd}
        onImportFile={handleImportFile}
        onManagePeople={startManagePeople}
        onTripSettings={startTripSettings}
        onBack={onBack}
      />

      <main className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        {managingTrip ? (
          <TripSettingsSheet
            data={trip}
            canDelete={
              trip.people.find((p) => p.userId === user.id)?.role === 'owner'
            }
            onSave={actions.update}
            onDelete={actions.deleteTrip}
            onClose={() => setManagingTrip(false)}
          />
        ) : managingPeople ? (
          <PeopleSheet
            tripId={trip.id}
            data={trip}
            onAddMember={actions.addMember}
            onRemoveMember={actions.removeMember}
            onClose={() => setManagingPeople(false)}
          />
        ) : importReview ? (
          <ImportReviewSheet
            data={trip}
            result={importReview}
            onConfirm={async (expenses) => {
              try {
                await actions.addExpenses(expenses)
                setImportReview(null)
              } catch (err) {
                toastError(err)
              }
            }}
            onCancel={() => setImportReview(null)}
          />
        ) : activePerson ? (
          <PersonSheet
            data={trip}
            person={activePerson}
            balances={balances}
            transfers={transfers}
            onAddCharge={(c) => run(actions.addCharge(c))}
            onDeleteCharge={(id) => run(actions.deleteCharge(id))}
            onRecordSettlement={recordSettlement}
          />
        ) : (
          <OverviewSheet
            data={trip}
            balances={balances}
            transfers={transfers}
            onRecordSettlement={recordSettlement}
            onDeleteSettlement={(id) => run(actions.deleteSettlement(id))}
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
      </main>

      <SheetTabs
        data={trip}
        balances={balances}
        activePersonId={activePersonId}
        onSelect={selectSheet}
      />
    </div>
  )
}
