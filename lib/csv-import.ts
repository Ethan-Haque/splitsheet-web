import { round2, type Category } from '@/lib/expense-data'

/** One importable statement transaction, category pre-guessed. */
export type StatementRow = {
  date: string // ISO yyyy-mm-dd
  description: string
  /** Extra context from the bank (location, payment method); review-only. */
  subDescription: string
  amount: number
  category: Category
}

export type StatementParseResult =
  | { ok: true; rows: StatementRow[]; skipped: number }
  | { ok: false; error: string }

/** Minimal CSV parser: quoted fields, "" escapes, embedded commas/newlines. */
export function parseCsv(text: string): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let field = ''
  let inQuotes = false

  function endField() {
    record.push(field)
    field = ''
  }
  function endRecord() {
    endField()
    // A lone empty field is a blank line, not a record.
    if (record.length > 1 || record[0] !== '') records.push(record)
    record = []
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      endField()
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      endRecord()
    } else {
      field += ch
    }
  }
  endRecord()
  return records
}

/** Which rows are expenses and how their amounts are signed. */
export type SignConvention =
  | 'debit-type-column' // a Debit/Credit column marks expenses
  | 'positive-is-expense' // charges positive, credits negative (skipped)
  | 'negative-is-expense' // charges negative (sign flipped), credits skipped

export type DateFormat = 'ymd' | 'mdy' | 'dmy'

/** How a CSV's columns map onto importable expenses. Indexes are 0-based. */
export type ColumnMapping = {
  date: number
  description: number
  amount: number
  /** Extra context column, shown in review; -1 for none. */
  subDescription: number
  /** Debit/Credit column; used only with 'debit-type-column'. */
  type: number
  sign: SignConvention
  dateFormat: DateFormat
}

/**
 * The known card-statement export (Date, Description, "Type of Transaction",
 * Amount headers), or null when a mapping step is needed.
 */
export function detectMapping(header: string[]): ColumnMapping | null {
  const cols = header.map((h) => h.trim().toLowerCase())
  const mapping: ColumnMapping = {
    date: cols.indexOf('date'),
    description: cols.indexOf('description'),
    subDescription: cols.indexOf('sub-description'),
    type: cols.indexOf('type of transaction'),
    amount: cols.indexOf('amount'),
    sign: 'debit-type-column',
    dateFormat: 'ymd',
  }
  if (
    mapping.date < 0 ||
    mapping.description < 0 ||
    mapping.type < 0 ||
    mapping.amount < 0
  ) {
    return null
  }
  return mapping
}

/** Fuzzy prefill for the mapping UI when detection fails. Always returns a
    complete mapping; the user corrects it against the live preview. */
export function suggestMapping(header: string[], records: string[][]): ColumnMapping {
  const cols = header.map((h) => h.trim().toLowerCase())
  const find = (...needles: string[]) =>
    cols.findIndex((c) => needles.some((n) => c.includes(n)))

  const date = find('date', 'posted')
  const description = find('description', 'merchant', 'payee', 'details', 'name')
  const amount = find('amount', 'debit', 'value', 'total')
  const type = find('type')

  const mapping: ColumnMapping = {
    date: date >= 0 ? date : 0,
    description: description >= 0 ? description : Math.min(1, header.length - 1),
    amount: amount >= 0 ? amount : header.length - 1,
    subDescription: find('sub-description', 'memo'),
    type: -1,
    sign: 'positive-is-expense',
    dateFormat: 'ymd',
  }

  // Sample the data to guess the sign convention and date format.
  const sample = records.slice(0, 50)
  if (sample.some((r) => parseAmountCell(r[mapping.amount] ?? '') < 0)) {
    mapping.sign = 'negative-is-expense'
  } else if (type >= 0 && sample.some((r) => /debit/i.test(r[type] ?? ''))) {
    mapping.sign = 'debit-type-column'
    mapping.type = type
  }
  const firstDate = sample.map((r) => (r[mapping.date] ?? '').trim()).find(Boolean)
  if (firstDate && !/^\d{4}[-/.]/.test(firstDate)) {
    const [first] = firstDate.split(/[-/.]/)
    mapping.dateFormat = Number.parseInt(first ?? '', 10) > 12 ? 'dmy' : 'mdy'
  }
  return mapping
}

/** '1,234.56', '$12', and '(12.50)' (negative) all parse; NaN when hopeless. */
function parseAmountCell(raw: string): number {
  let s = raw.trim()
  let negative = false
  if (/^\(.*\)$/.test(s)) {
    negative = true
    s = s.slice(1, -1)
  }
  const n = Number.parseFloat(s.replace(/[^0-9.\-]/g, ''))
  return negative ? -n : n
}

/** Normalizes a raw date cell to ISO yyyy-mm-dd, or null when unreadable. */
function normalizeDate(raw: string, format: DateFormat): string | null {
  const parts = raw.trim().split(/[-/.]/)
  if (parts.length !== 3) return null
  let [y, m, d] = parts as [string, string, string]
  if (format === 'mdy') [m, d, y] = parts as [string, string, string]
  if (format === 'dmy') [d, m, y] = parts as [string, string, string]
  if (y.length === 2) y = `20${y}`
  if (!/^\d{4}$/.test(y) || !/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(d)) return null
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  const dt = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso) return null
  return iso
}

/**
 * Turns data records (header already stripped) into importable rows using the
 * given mapping. Non-expense rows (credits, non-Debit types) are dropped
 * silently; rows that should be expenses but are unreadable count as skipped.
 */
export function parseWithMapping(
  records: string[][],
  mapping: ColumnMapping,
): StatementParseResult {
  const rows: StatementRow[] = []
  let skipped = 0
  for (const record of records) {
    const cell = (index: number) => (index >= 0 ? (record[index] ?? '').trim() : '')

    if (mapping.sign === 'debit-type-column') {
      if (cell(mapping.type).toLowerCase() !== 'debit') continue
    }

    let amount = parseAmountCell(cell(mapping.amount))
    if (mapping.sign === 'positive-is-expense' && amount < 0) continue
    if (mapping.sign === 'negative-is-expense') {
      if (amount > 0) continue
      amount = -amount
    }

    const date = normalizeDate(cell(mapping.date), mapping.dateFormat)
    const description = cell(mapping.description)
    if (!date || description === '' || !Number.isFinite(amount) || amount <= 0) {
      skipped++
      continue
    }

    const subDescription = cell(mapping.subDescription)
    rows.push({
      date,
      description,
      subDescription,
      amount: round2(amount),
      category: guessCategory(`${description} ${subDescription}`),
    })
  }
  return { ok: true, rows, skipped }
}

/**
 * One-shot parse for the known statement shape: detect the mapping from the
 * header and apply it. Files that need the interactive mapping step return an
 * error here (the import flow goes through detectMapping/parseWithMapping).
 */
export function parseStatement(text: string): StatementParseResult {
  const records = parseCsv(text)
  if (records.length === 0) return { ok: false, error: 'The file is empty.' }
  const mapping = detectMapping(records[0]!)
  if (!mapping) {
    return { ok: false, error: "This doesn't look like a card statement export." }
  }
  return parseWithMapping(records.slice(1), mapping)
}

/** First matching keyword wins; earlier categories take precedence. */
const CATEGORY_KEYWORDS: ReadonlyArray<[Category, string[]]> = [
  [
    'Transport',
    ['uber', 'lyft', 'taxi', 'clipper', 'suica', 'orca', 'parking', 'airline', 'transit', 'ferry', 'renta', 'shuttle', 'rail ', 'gas ', 'fuel', 'eneos', 'idemitsu'],
  ],
  [
    'Lodging',
    ['hotel', 'hoteru', ' inn', 'suites', 'agoda', 'airbnb', 'hostel', 'resort', 'marriott', 'hilton', 'hyatt', 'booking.com'],
  ],
  [
    'Groceries',
    ['familymart', 'lawson', '7-eleven', 'seven eleven', 'ministop', 'market', 'grocery', 'supermarket', 'safeway', 'costco'],
  ],
  [
    'Drinks',
    ['bar ', 'brewery', 'brewing', 'pub ', 'izakaya', 'liquor', 'wine'],
  ],
  [
    'Food',
    ['starbucks', 'coffee', 'cafe', 'burger', 'sushi', 'curry', 'ramen', 'pizza', 'mcdonald', 'shake shack', 'restaurant', 'grill', 'bakery', 'diner', 'donut', 'kitchen'],
  ],
]

export function guessCategory(text: string): Category {
  const haystack = text.toLowerCase()
  for (const [category, keywords] of CATEGORY_KEYWORDS) {
    if (keywords.some((k) => haystack.includes(k))) return category
  }
  return 'Other'
}

/** Normalized dedupe key shared by import rows and existing expenses. */
export function duplicateKey(
  date: string,
  description: string,
  amount: number,
): string {
  return `${date}|${description.trim().toLowerCase()}|${amount.toFixed(2)}`
}
