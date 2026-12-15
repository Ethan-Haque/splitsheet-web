import { describe, expect, it } from 'vitest'
import { buildLedgerCsv, buildSettleUpCsv, csvField, exportFileName } from '@/lib/csv-export'
import type { TripData } from '@/lib/expense-data'

const data: TripData = {
  name: 'Tokyo, "the big one"',
  currency: '¥',
  currencyCode: 'JPY',
  people: [
    { id: 'a', name: 'Ana', color: 1 },
    { id: 'b', name: 'Ben', color: 2 },
  ],
  expenses: [
    {
      id: 'e1',
      date: '2026-07-01',
      description: 'Sushi, drinks\nand dessert',
      category: 'Food',
      paidBy: 'a',
      amount: 90,
      participants: ['a', 'b'],
      splitMode: 'equal',
    },
  ],
  charges: [{ id: 'c1', from: 'b', to: 'a', description: 'Taxi "IOU"', amount: 10 }],
  settlements: [
    { id: 's1', from: 'b', to: 'a', date: '2026-07-02', note: 'cash', amount: 20, status: 'confirmed', recordedBy: null, confirmedAt: null },
  ],
}

describe('csvField', () => {
  it('quotes commas, quotes, and newlines per RFC 4180', () => {
    expect(csvField('plain')).toBe('plain')
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField('two\nlines')).toBe('"two\nlines"')
  })
})

describe('buildLedgerCsv', () => {
  it('emits expenses with per-member share columns, then charges and payments', () => {
    const csv = buildLedgerCsv(data)
    const lines = csv.split('\r\n')
    expect(lines[0]).toBe(
      'Date,Description,Category,Paid by,Amount,Currency,Split mode,Paid amount,Paid currency,Rate,Ana share,Ben share',
    )
    expect(lines[1]).toBe(
      '2026-07-01,"Sushi, drinks\nand dessert",Food,Ana,90.00,JPY,equal,,,,45.00,45.00',
    )
    expect(csv).toContain('Charges')
    expect(csv).toContain('Ben,Ana,"Taxi ""IOU""",10.00,JPY')
    expect(csv).toContain('Payments')
    expect(csv).toContain('2026-07-02,Ben,Ana,cash,20.00,JPY')
  })

  it('adds the paid amount, currency and rate of a foreign-currency expense', () => {
    const converted: TripData = {
      ...data,
      expenses: [
        { ...data.expenses[0]!, amount: 9000, original: { amount: 60, currency: 'USD', rate: 150 } },
      ],
    }
    expect(buildLedgerCsv(converted).split('\r\n')[1]).toContain(
      'Food,Ana,9000.00,JPY,equal,60.00,USD,150,4500.00,4500.00',
    )
  })

  it('names removed members gracefully', () => {
    const orphan: TripData = {
      ...data,
      expenses: [{ ...data.expenses[0]!, paidBy: 'gone' }],
    }
    expect(buildLedgerCsv(orphan)).toContain('Removed member')
  })
})

describe('buildSettleUpCsv', () => {
  it('lists net balances and the suggested transfers', () => {
    const csv = buildSettleUpCsv(data)
    // Ana: +90 - 45 (share) + 10 (charge) - 20 (received payment... sign: settlement
    // moves payer up) → Ana net = 45 + 10 - 20 = 35; Ben = -35.
    expect(csv).toContain('Ana,35.00,JPY')
    expect(csv).toContain('Ben,-35.00,JPY')
    expect(csv).toContain('Suggested payments')
    expect(csv).toContain('Ben,Ana,35.00,JPY')
  })
})

describe('exportFileName', () => {
  it('slugs the trip name', () => {
    expect(exportFileName('Tokyo 2026!', 'ledger')).toBe('tokyo-2026-ledger.csv')
    expect(exportFileName('___', 'settle-up')).toBe('trip-settle-up.csv')
  })
})
