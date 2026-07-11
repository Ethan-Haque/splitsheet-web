import { describe, expect, it } from 'vitest'
import {
  detectMapping,
  duplicateKey,
  guessCategory,
  parseCsv,
  parseStatement,
  parseWithMapping,
  suggestMapping,
} from '@/lib/csv-import'

const HEADER = 'Date,Description,Sub-description,Type of Transaction,Amount'

describe('parseCsv', () => {
  it('parses plain rows', () => {
    expect(parseCsv('a,b\nc,d')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ])
  })

  it('keeps commas inside quoted fields', () => {
    expect(parseCsv('"a,b",c')).toEqual([['a,b', 'c']])
  })

  it('unescapes doubled quotes', () => {
    expect(parseCsv('"say ""hi""",x')).toEqual([['say "hi"', 'x']])
  })

  it('keeps newlines inside quoted fields', () => {
    expect(parseCsv('"line1\nline2",x')).toEqual([['line1\nline2', 'x']])
  })

  it('handles CRLF line endings', () => {
    expect(parseCsv('a,b\r\nc,d\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ])
  })

  it('drops blank lines but keeps records of empty fields', () => {
    expect(parseCsv('a\n\nb')).toEqual([['a'], ['b']])
    expect(parseCsv(',')).toEqual([['', '']])
  })

  it('flushes the last record without a trailing newline', () => {
    expect(parseCsv('a,b')).toEqual([['a', 'b']])
  })
})

describe('parseStatement', () => {
  const statement = (...rows: string[]) => [HEADER, ...rows].join('\n')

  it('rejects an empty file', () => {
    expect(parseStatement('')).toEqual({ ok: false, error: 'The file is empty.' })
  })

  it('rejects files missing the expected headers', () => {
    const result = parseStatement('Foo,Bar\n1,2')
    expect(result).toEqual({
      ok: false,
      error: "This doesn't look like a card statement export.",
    })
  })

  it('matches headers case-insensitively and ignores extra columns', () => {
    const result = parseStatement(
      'Status,DATE,DESCRIPTION,TYPE OF TRANSACTION,AMOUNT\nposted,2026-07-01,Coffee,Debit,4.50',
    )
    expect(result).toEqual({
      ok: true,
      skipped: 0,
      rows: [
        {
          date: '2026-07-01',
          description: 'Coffee',
          subDescription: '',
          amount: 4.5,
          category: 'Food',
        },
      ],
    })
  })

  it('drops non-Debit rows silently without counting them as skipped', () => {
    const result = parseStatement(
      statement(
        '2026-07-01,Refund,,Credit,12.00',
        '2026-07-02,Hotel Nikko,,Debit,180.00',
      ),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.rows).toHaveLength(1)
    expect(result.rows[0].description).toBe('Hotel Nikko')
    expect(result.skipped).toBe(0)
  })

  it('counts malformed debit rows as skipped', () => {
    const result = parseStatement(
      statement(
        '07/01/2026,Bad date,,Debit,10.00',
        '2026-07-01,,,Debit,10.00',
        '2026-07-01,Bad amount,,Debit,abc',
        '2026-07-01,Negative,,Debit,-5.00',
        '2026-07-01,Good,,Debit,10.00',
      ),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.rows).toHaveLength(1)
    expect(result.skipped).toBe(4)
  })

  it('parses quoted amounts with thousands separators', () => {
    const result = parseStatement(statement('2026-07-01,Flights,,Debit,"1,234.56"'))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.rows[0].amount).toBe(1234.56)
  })

  it('works without the optional sub-description column', () => {
    const result = parseStatement(
      'Date,Description,Type of Transaction,Amount\n2026-07-01,Taxi,Debit,20.00',
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.rows[0]).toMatchObject({
      description: 'Taxi',
      subDescription: '',
      category: 'Transport',
    })
  })

  it('uses the sub-description when guessing the category', () => {
    const result = parseStatement(statement('2026-07-01,ACME 123,Airbnb Osaka,Debit,300.00'))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.rows[0].category).toBe('Lodging')
  })
})

describe('guessCategory', () => {
  it('gives earlier categories precedence on overlapping keywords', () => {
    // 'gas ' (Transport) beats 'market' (Groceries).
    expect(guessCategory('gas station market')).toBe('Transport')
    // 'hotel' (Lodging) beats 'bar ' (Drinks).
    expect(guessCategory('hotel bar and lounge')).toBe('Lodging')
  })

  it('matches case-insensitively and defaults to Other', () => {
    expect(guessCategory('STARBUCKS ROASTERY')).toBe('Food')
    expect(guessCategory('mystery merchant')).toBe('Other')
  })
})

describe('duplicateKey', () => {
  it('normalizes case, whitespace, and amount precision', () => {
    expect(duplicateKey('2026-07-01', '  Coffee Shop ', 12.5)).toBe(
      '2026-07-01|coffee shop|12.50',
    )
    expect(duplicateKey('2026-07-01', 'coffee shop', 12.5)).toBe(
      duplicateKey('2026-07-01', 'COFFEE SHOP', 12.5),
    )
  })
})

describe('detectMapping', () => {
  it('detects the known statement header regardless of column order', () => {
    const m = detectMapping(['Amount', 'Date', 'Type of Transaction', 'Description'])
    expect(m).toMatchObject({
      date: 1,
      description: 3,
      type: 2,
      amount: 0,
      sign: 'debit-type-column',
      dateFormat: 'ymd',
    })
  })

  it('returns null when a required column is missing', () => {
    expect(detectMapping(['Date', 'Description', 'Amount'])).toBeNull()
    expect(detectMapping(['Posted', 'Merchant', 'Value'])).toBeNull()
  })
})

describe('parseWithMapping', () => {
  const base = {
    date: 0,
    description: 1,
    amount: 2,
    subDescription: -1,
    type: -1,
  } as const

  it('handles positive-is-expense, silently dropping credits', () => {
    const result = parseWithMapping(
      [
        ['2026-07-01', 'Dinner', '45.50'],
        ['2026-07-02', 'Refund', '-12.00'],
        ['2026-07-03', 'Hotel', '1,200.00'],
      ],
      { ...base, sign: 'positive-is-expense', dateFormat: 'ymd' },
    )
    expect(result).toEqual({
      ok: true,
      skipped: 0,
      rows: [
        expect.objectContaining({ description: 'Dinner', amount: 45.5 }),
        expect.objectContaining({ description: 'Hotel', amount: 1200 }),
      ],
    })
  })

  it('handles negative-is-expense with sign flip and parenthesized negatives', () => {
    const result = parseWithMapping(
      [
        ['2026-07-01', 'Dinner', '-45.50'],
        ['2026-07-02', 'Paycheck', '500.00'],
        ['2026-07-03', 'Taxi', '(12.25)'],
      ],
      { ...base, sign: 'negative-is-expense', dateFormat: 'ymd' },
    )
    expect(result.ok && result.rows.map((r) => r.amount)).toEqual([45.5, 12.25])
  })

  it('filters by the Debit type column', () => {
    const result = parseWithMapping(
      [
        ['2026-07-01', 'Dinner', '45.50', 'Debit'],
        ['2026-07-02', 'Payment', '45.50', 'Credit'],
      ],
      { ...base, type: 3, sign: 'debit-type-column', dateFormat: 'ymd' },
    )
    expect(result.ok && result.rows).toHaveLength(1)
  })

  it('normalizes mdy and dmy dates and skips unreadable ones', () => {
    const mdy = parseWithMapping(
      [
        ['7/1/2026', 'Dinner', '10'],
        ['13/45/2026', 'Broken', '10'],
      ],
      { ...base, sign: 'positive-is-expense', dateFormat: 'mdy' },
    )
    expect(mdy.ok && mdy.rows[0]!.date).toBe('2026-07-01')
    expect(mdy.ok && mdy.skipped).toBe(1)

    const dmy = parseWithMapping(
      [['1/7/26', 'Dinner', '10']],
      { ...base, sign: 'positive-is-expense', dateFormat: 'dmy' },
    )
    expect(dmy.ok && dmy.rows[0]!.date).toBe('2026-07-01')
  })
})

describe('suggestMapping', () => {
  it('prefills columns from fuzzy header names and sniffs the sign', () => {
    const header = ['Posted Date', 'Merchant Name', 'Transaction Amount']
    const m = suggestMapping(header, [
      ['7/1/2026', 'Dinner', '-45.50'],
      ['7/2/2026', 'Hotel', '-120.00'],
    ])
    expect(m).toMatchObject({
      date: 0,
      description: 1,
      amount: 2,
      sign: 'negative-is-expense',
      dateFormat: 'mdy',
    })
  })

  it('detects a debit/credit type column when amounts are positive', () => {
    const m = suggestMapping(
      ['Date', 'Details', 'Type', 'Amount'],
      [['2026-07-01', 'Dinner', 'Debit', '45.50']],
    )
    expect(m.sign).toBe('debit-type-column')
    expect(m.type).toBe(2)
    expect(m.dateFormat).toBe('ymd')
  })

  it('guesses dmy when the first date part exceeds 12', () => {
    const m = suggestMapping(
      ['Date', 'Description', 'Amount'],
      [['25/12/2026', 'Dinner', '45.50']],
    )
    expect(m.dateFormat).toBe('dmy')
  })
})
