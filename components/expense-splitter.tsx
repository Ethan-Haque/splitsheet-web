'use client'

import { useMemo, useState } from 'react'
import { computeBalances, computeSettlements } from '@/lib/expense-data'
import { parseStatement, type StatementParseResult } from '@/lib/csv-import'
import { useTrip } from '@/lib/trips-store'
import type { Trip } from '@/lib/trips-data'
import { SpreadsheetToolbar } from '@/components/spreadsheet-toolbar'
import { SheetTabs } from '@/components/sheet-tabs'
import { OverviewSheet } from '@/components/overview-sheet'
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
    }
  }

  function startAdd() {
    setActivePersonId(null)
    setImportReview(null)
    setAdding(true)
  }

  async function handleImportFile(file: File) {
    setImportReview(parseStatement(await file.text()))
    setActivePersonId(null)
    setAdding(false)
  }

  const activePerson = activePersonId
    ? trip.people.find((p) => p.id === activePersonId)
    : undefined

  return (
    <div className="flex h-dvh flex-col bg-background">
      <SpreadsheetToolbar
        data={trip}
        onRename={actions.rename}
        onAddExpense={startAdd}
        onImportFile={handleImportFile}
        onBack={onBack}
      />

      <main className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        {importReview ? (
          <ImportReviewSheet
            data={trip}
            result={importReview}
            onConfirm={(expenses) => {
              actions.addExpenses(expenses)
              setImportReview(null)
            }}
            onCancel={() => setImportReview(null)}
          />
        ) : activePerson ? (
          <PersonSheet
            data={trip}
            person={activePerson}
            balances={balances}
            settlements={settlements}
            onAddCharge={actions.addCharge}
            onDeleteCharge={actions.deleteCharge}
          />
        ) : (
          <OverviewSheet
            data={trip}
            balances={balances}
            settlements={settlements}
            adding={adding}
            onAdd={(e) => {
              actions.addExpense(e)
              setAdding(false)
            }}
            onCancelAdd={() => setAdding(false)}
            onDelete={actions.deleteExpense}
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
