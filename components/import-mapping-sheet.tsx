'use client'

import { useMemo, useState } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDate, formatMoney, type TripData } from '@/lib/expense-data'
import {
  parseWithMapping,
  type ColumnMapping,
  type DateFormat,
  type SignConvention,
} from '@/lib/csv-import'
import { LedgerCard, SheetHeader, Stat } from '@/components/ledger'

const FIELD_CLASS =
  'rounded-sm border border-input bg-card px-2 py-1.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring'

const SIGN_OPTIONS: { value: SignConvention; label: string }[] = [
  { value: 'positive-is-expense', label: 'Charges are positive amounts' },
  { value: 'negative-is-expense', label: 'Charges are negative amounts' },
  { value: 'debit-type-column', label: 'A column marks Debit / Credit' },
]

const DATE_FORMATS: { value: DateFormat; label: string }[] = [
  { value: 'ymd', label: 'Year-Month-Day (2026-07-01)' },
  { value: 'mdy', label: 'Month/Day/Year (7/1/2026)' },
  { value: 'dmy', label: 'Day/Month/Year (1/7/2026)' },
]

const PREVIEW_ROWS = 5

/**
 * Shown when a CSV doesn't match the known statement shape: pick which
 * columns hold the date/description/amount and how expenses are signed, with
 * a live preview of what will import.
 */
export function ImportMappingSheet({
  data,
  header,
  records,
  initial,
  onContinue,
  onCancel,
}: {
  data: TripData
  header: string[]
  records: string[][]
  initial: ColumnMapping
  onContinue: (mapping: ColumnMapping) => void
  onCancel: () => void
}) {
  const [mapping, setMapping] = useState<ColumnMapping>(initial)

  const preview = useMemo(() => parseWithMapping(records, mapping), [records, mapping])
  const previewRows = preview.ok ? preview.rows.slice(0, PREVIEW_ROWS) : []
  const importable = preview.ok ? preview.rows.length : 0
  const skipped = preview.ok ? preview.skipped : 0

  const set = <K extends keyof ColumnMapping>(key: K, value: ColumnMapping[K]) =>
    setMapping((prev) => ({ ...prev, [key]: value }))

  const typeNeeded = mapping.sign === 'debit-type-column'
  const valid = !typeNeeded || mapping.type >= 0

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <SheetHeader
        title="Map columns"
        subtitle="This file doesn't match a known statement layout. Point each field at the right column."
      >
        <Stat label="Rows" value={String(records.length)} />
        <Stat label="Will import" value={String(importable)} />
        <Stat label="Skipped" value={String(skipped)} />
      </SheetHeader>

      <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
        <ColumnSelect
          label="Date"
          value={mapping.date}
          header={header}
          onChange={(i) => set('date', i)}
        />
        <ColumnSelect
          label="Description"
          value={mapping.description}
          header={header}
          onChange={(i) => set('description', i)}
        />
        <ColumnSelect
          label="Amount"
          value={mapping.amount}
          header={header}
          onChange={(i) => set('amount', i)}
        />
        <ColumnSelect
          label="Extra details (optional)"
          value={mapping.subDescription}
          header={header}
          onChange={(i) => set('subDescription', i)}
          allowNone
        />
        <Field label="Date format">
          <select
            value={mapping.dateFormat}
            onChange={(e) => set('dateFormat', e.target.value as DateFormat)}
            className={FIELD_CLASS}
          >
            {DATE_FORMATS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Which rows are charges?">
          <select
            value={mapping.sign}
            onChange={(e) => set('sign', e.target.value as SignConvention)}
            className={FIELD_CLASS}
          >
            {SIGN_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        {typeNeeded && (
          <ColumnSelect
            label="Debit/Credit column"
            value={mapping.type}
            header={header}
            onChange={(i) => set('type', i)}
            allowNone
          />
        )}
      </div>

      {/* Live preview */}
      <h3 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-foreground">
        Preview
      </h3>
      <LedgerCard>
        {previewRows.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            Nothing parses with this mapping yet — adjust the columns above.
          </p>
        ) : (
          previewRows.map((r, i) => (
            <div
              key={i}
              className="flex items-center gap-3 border-b border-border px-4 py-2.5 text-sm last:border-b-0"
            >
              <span className="w-14 shrink-0 font-mono text-xs text-muted-foreground">
                {formatDate(r.date)}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                {r.description}
              </span>
              <span className="hidden truncate text-xs text-muted-foreground sm:inline">
                {r.subDescription}
              </span>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">
                {r.category}
              </span>
              <span className="shrink-0 font-mono tabular-nums text-foreground">
                {formatMoney(r.amount, data.currencyCode)}
              </span>
            </div>
          ))
        )}
      </LedgerCard>
      {importable > PREVIEW_ROWS && (
        <p className="mt-2 text-xs text-muted-foreground">
          Showing {PREVIEW_ROWS} of {importable} rows.
        </p>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} className="gap-1">
          <X className="size-4" aria-hidden />
          Cancel
        </Button>
        <Button
          onClick={() => onContinue(mapping)}
          disabled={!valid || importable === 0}
          className="gap-1"
        >
          Continue to review
          <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  )
}

function ColumnSelect({
  label,
  value,
  header,
  onChange,
  allowNone = false,
}: {
  label: string
  value: number
  header: string[]
  onChange: (index: number) => void
  allowNone?: boolean
}) {
  return (
    <Field label={label}>
      <select
        value={value}
        onChange={(e) => onChange(Number.parseInt(e.target.value, 10))}
        className={FIELD_CLASS}
        aria-label={label}
      >
        {allowNone && <option value={-1}>None</option>}
        {header.map((h, i) => (
          <option key={i} value={i}>
            {h.trim() || `Column ${i + 1}`}
          </option>
        ))}
      </select>
    </Field>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  )
}
