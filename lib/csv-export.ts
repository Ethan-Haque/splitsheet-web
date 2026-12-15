import {
  computeBalances,
  computeSettlements,
  personById,
  round2,
  shareOf,
  type TripData,
} from '@/lib/expense-data'

/** RFC-4180 quoting: wrap when the value holds a comma, quote, or newline. */
export function csvField(value: string | number): string {
  const s = String(value)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function line(fields: (string | number)[]): string {
  return fields.map(csvField).join(',')
}

/** Raw numbers for spreadsheets — never the display formatter. */
function money(n: number): string {
  return round2(n).toFixed(2)
}

function nameOf(data: TripData, id: string): string {
  return personById(data, id)?.name ?? 'Removed member'
}

/**
 * The full trip ledger: expenses (with one share column per member), then
 * charges and recorded payments as separate sections.
 */
export function buildLedgerCsv(data: TripData): string {
  const rows: string[] = []
  const memberCols = data.people.map((p) => `${p.name} share`)

  rows.push(
    line([
      'Date',
      'Description',
      'Category',
      'Paid by',
      'Amount',
      'Currency',
      'Split mode',
      'Paid amount',
      'Paid currency',
      'Rate',
      ...memberCols,
    ]),
  )
  for (const e of data.expenses) {
    rows.push(
      line([
        e.date,
        e.description,
        e.category,
        nameOf(data, e.paidBy),
        money(e.amount),
        data.currencyCode,
        e.splitMode,
        // What was paid, when it was a foreign currency; blank otherwise.
        e.original ? money(e.original.amount) : '',
        e.original?.currency ?? '',
        e.original?.rate ?? '',
        ...data.people.map((p) => money(shareOf(e, p.id))),
      ]),
    )
  }

  if (data.charges.length > 0) {
    rows.push('', line(['Charges']), line(['From', 'To', 'Description', 'Amount', 'Currency']))
    for (const c of data.charges) {
      rows.push(
        line([
          nameOf(data, c.from),
          nameOf(data, c.to),
          c.description,
          money(c.amount),
          data.currencyCode,
        ]),
      )
    }
  }

  if (data.settlements.length > 0) {
    rows.push(
      '',
      line(['Payments']),
      line(['Date', 'From', 'To', 'Note', 'Amount', 'Currency', 'Status']),
    )
    for (const s of data.settlements) {
      rows.push(
        line([
          s.date,
          nameOf(data, s.from),
          nameOf(data, s.to),
          s.note,
          money(s.amount),
          data.currencyCode,
          s.status,
        ]),
      )
    }
  }

  return rows.join('\r\n') + '\r\n'
}

/** Per-person net positions plus the suggested transfers. */
export function buildSettleUpCsv(data: TripData): string {
  const balances = computeBalances(data)
  const transfers = computeSettlements(data, balances)
  const rows: string[] = []

  rows.push(line(['Person', 'Net balance', 'Currency']))
  for (const p of data.people) {
    rows.push(line([p.name, money(balances[p.id] ?? 0), data.currencyCode]))
  }

  rows.push('', line(['Suggested payments']), line(['From', 'To', 'Amount', 'Currency']))
  for (const t of transfers) {
    rows.push(
      line([nameOf(data, t.from), nameOf(data, t.to), money(t.amount), data.currencyCode]),
    )
  }

  return rows.join('\r\n') + '\r\n'
}

/** Turns a trip name into a safe filename chunk. */
export function exportFileName(tripName: string, suffix: string): string {
  const slug =
    tripName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'trip'
  return `${slug}-${suffix}.csv`
}

/** Browser-only: triggers a download of the given CSV text. */
export function downloadCsv(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
