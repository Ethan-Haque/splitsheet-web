import { describe, expect, it } from 'vitest'
import {
  duplicateKey,
  guessCategory,
  parseCsv,
  parseStatement,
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
