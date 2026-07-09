'use client'

import { useMemo, useState } from 'react'
import { errorMessage } from '@/lib/api'
import { computeBalances, computeSettlements } from '@/lib/expense-data'
import { parseStatement, type StatementParseResult } from '@/lib/csv-import'
import { useTrip } from '@/lib/trips-store'
import type { Trip } from '@/lib/trips-data'
import { SpreadsheetToolbar } from '@/components/spreadsheet-toolbar'
import { SheetTabs } from '@/components/sheet-tabs'
import { OverviewSheet } from '@/components/overview-sheet'
import { PeopleSheet } from '@/components/people-sheet'
import { PersonSheet } from '@/components/person-sheet'
import { ImportReviewSheet } from '@/components/import-review-sheet'

export function ExpenseSplitter({
  trip,
  onBack,
}: {
  trip: Trip
  onBack?: () => void
}) {
  const actions = useTrip(trip.id)
  const [activePersonId, setActivePersonId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [managingPeople, setManagingPeople] = useState(false)
  const [importReview, setImportReview] =
    useState<StatementParseResult | null>(null)

  const balances = useMemo(() => computeBalances(trip), [trip])
  const settlements = useMemo(
    () => computeSettlements(trip, balances),
    [trip, balances],
  )

  function selectSheet(personId: string | null) {
    setActivePersonId(personId)
    if (personId !== null) {
      setAdding(false)
      setImportReview(null)
      setManagingPeople(false)
    }
  }

  function startAdd() {
    setActivePersonId(null)
    setImportReview(null)
    setManagingPeople(false)
    setAdding(true)
  }

  function startManagePeople() {
    setActivePersonId(null)
    setImportReview(null)
    setAdding(false)
    setManagingPeople(true)
  }

  async function handleImportFile(file: File) {
    setImportReview(parseStatement(await file.text()))
    setActivePersonId(null)
    setAdding(false)
    setManagingPeople(false)
  }

  const activePerson = activePersonId
    ? trip.people.find((p) => p.id === activePersonId)
    : undefined

  /** Fire-and-forget a store mutation, surfacing API failures. */
  function run(mutation: Promise<void>) {
    mutation.catch((err) => window.alert(errorMessage(err)))
  }

  return (
    <div className="flex h-dvh flex-col bg-background">
      <SpreadsheetToolbar
        data={trip}
        onRename={actions.rename}
        onAddExpense={startAdd}
        onImportFile={handleImportFile}
        onManagePeople={startManagePeople}
        onBack={onBack}
      />

      <main className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        {managingPeople ? (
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
                window.alert(errorMessage(err))
              }
            }}
            onCancel={() => setImportReview(null)}
          />
        ) : activePerson ? (
          <PersonSheet
            data={trip}
            person={activePerson}
            balances={balances}
            settlements={settlements}
            onAddCharge={(c) => run(actions.addCharge(c))}
            onDeleteCharge={(id) => run(actions.deleteCharge(id))}
          />
        ) : (
          <OverviewSheet
            data={trip}
            balances={balances}
            settlements={settlements}
            adding={adding}
            onAdd={async (e) => {
              try {
                await actions.addExpense(e)
                setAdding(false)
              } catch (err) {
                window.alert(errorMessage(err))
              }
            }}
            onCancelAdd={() => setAdding(false)}
            onDelete={(id) => run(actions.deleteExpense(id))}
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
