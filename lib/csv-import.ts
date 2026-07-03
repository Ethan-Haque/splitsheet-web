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

/**
 * Parses a card statement export (header row with at least Date, Description,
 * "Type of Transaction", and Amount columns) into importable rows. Columns are
 * resolved by header name, so extra columns like Filter or Status are ignored.
 * Non-Debit rows are dropped; unreadable rows are counted in `skipped`.
 */
export function parseStatement(text: string): StatementParseResult {
  const records = parseCsv(text)
  if (records.length === 0) return { ok: false, error: 'The file is empty.' }

  const header = records[0].map((h) => h.trim().toLowerCase())
  const col = {
    date: header.indexOf('date'),
    description: header.indexOf('description'),
    subDescription: header.indexOf('sub-description'),
    type: header.indexOf('type of transaction'),
    amount: header.indexOf('amount'),
  }
  if (col.date < 0 || col.description < 0 || col.type < 0 || col.amount < 0) {
    return {
      ok: false,
      error: "This doesn't look like a card statement export.",
    }
  }

  const rows: StatementRow[] = []
  let skipped = 0
  for (const record of records.slice(1)) {
    const cell = (index: number) =>
      index >= 0 ? (record[index] ?? '').trim() : ''
    if (cell(col.type).toLowerCase() !== 'debit') continue

    const date = cell(col.date)
    const description = cell(col.description)
    const amount = Number.parseFloat(cell(col.amount).replace(/,/g, ''))
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      description === '' ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      skipped++
      continue
    }

    const subDescription = cell(col.subDescription)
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
