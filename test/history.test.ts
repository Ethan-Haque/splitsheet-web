import { describe, expect, it } from 'vitest'
import type { ActivityItem } from '@/lib/api'
import { activityLine, describeChange } from '@/lib/history'

const ctx = { currencyCode: 'USD', names: { m1: 'Ana', m2: 'Ben' } }

describe('describeChange', () => {
  it('lists only the fields an edit changed, formatted for reading', () => {
    const summary = describeChange(
      {
        entity: 'expense',
        id: 'e1',
        before: {
          description: 'Dinner',
          amount: 40,
          paidBy: 'm1',
          participants: ['m1', 'm2'],
        },
        after: {
          description: 'Dinner',
          amount: 400,
          paidBy: 'm2',
          participants: ['m1', 'm2'],
        },
      },
      ctx,
    )
    expect(summary).toEqual({
      kind: 'changed',
      title: 'Expense “Dinner”',
      fields: [
        { label: 'Amount', from: '$40.00', to: '$400.00' },
        { label: 'Paid by', from: 'Ana', to: 'Ben' },
      ],
    })
  })

  it('summarizes an added or removed row by its key fields', () => {
    const removed = describeChange(
      {
        entity: 'settlement',
        id: 's1',
        before: {
          from: 'm1',
          to: 'm2',
          amount: 12.5,
          date: '2026-07-03',
          note: '',
        },
        after: null,
      },
      ctx,
    )
    expect(removed.kind).toBe('removed')
    expect(removed.title).toBe('Payment Ana → Ben')
    expect(removed.fields).toEqual([
      { label: 'Amount', from: '$12.50', to: null },
      { label: 'From', from: 'Ana', to: null },
      { label: 'To', from: 'Ben', to: null },
      { label: 'Date', from: 'Jul 3', to: null },
    ])
  })

  it('names someone who has since left as a removed person', () => {
    const added = describeChange(
      {
        entity: 'charge',
        id: 'c1',
        before: null,
        after: { description: 'Taxi', amount: 8, from: 'gone', to: 'm1' },
      },
      ctx,
    )
    expect(added.fields).toContainEqual({
      label: 'From',
      from: null,
      to: 'Removed person',
    })
  })

  it('uses the trip currency', () => {
    const summary = describeChange(
      {
        entity: 'trip',
        id: 't',
        before: { budget: 1000 },
        after: { budget: 2000 },
      },
      { ...ctx, currencyCode: 'JPY' },
    )
    expect(summary.fields).toEqual([{ label: 'Budget', from: '¥1,000', to: '¥2,000' }])
  })
})

describe('activityLine', () => {
  const base: ActivityItem = {
    id: 'a',
    tripId: 't',
    tripName: 'Trip',
    type: '',
    actorName: 'Ana',
    actorColor: 1,
    createdAt: '2026-07-01T00:00:00Z',
  }

  it('phrases history and access entries', () => {
    expect(activityLine({ ...base, type: 'history.restored', count: 3 })).toEqual({
      action: 'restored an earlier version',
      detail: '3 rows',
    })
    expect(
      activityLine({
        ...base,
        type: 'member.role_changed',
        targetName: 'Ben',
        role: 'viewer',
      }),
    ).toEqual({ action: 'changed access for', detail: 'Ben → View only' })
  })

  it('names the entry an undo or restore acted on', () => {
    const deleted = { type: 'expense.deleted', actorName: 'Vera', description: 'Hotel' }
    expect(activityLine({ ...base, type: 'history.reverted', of: deleted })).toEqual({
      action: 'undid',
      detail: 'Vera deleted Hotel',
    })
    expect(
      activityLine({ ...base, type: 'history.restored', of: deleted, position: 'before' }),
    ).toEqual({ action: 'restored the sheet to', detail: 'just before: Vera deleted Hotel' })
    expect(activityLine({ ...base, type: 'history.reverted', of: deleted, redo: true })).toEqual({
      action: 'redid',
      detail: 'Vera deleted Hotel',
    })
    const restore = {
      type: 'history.restored',
      actorName: 'Olive',
      position: 'after' as const,
      of: { type: 'expense.added', actorName: 'Olive', description: 'Taxi' },
    }
    expect(activityLine({ ...base, type: 'history.reverted', of: restore })).toEqual({
      action: 'undid',
      detail: 'Olive restored the sheet to just after: Olive added Taxi',
    })
  })
})
