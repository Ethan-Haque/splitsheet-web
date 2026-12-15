import { describe, expect, it } from 'vitest'
import { ApiError, type NewExpense } from '@/lib/api'
import type { Expense } from '@/lib/expense-data'
import { flushQueue, withPending, type QueuedAdd } from '@/lib/offline-queue'

const body: NewExpense = {
  date: '2026-12-14',
  description: 'Coffee',
  category: 'Food',
  paidBy: 'a',
  amount: 5,
  participants: ['a', 'b'],
  splitMode: 'equal',
}

function item(n: number): QueuedAdd {
  return {
    tempId: `pending-${n}`,
    tripId: 't1',
    body: { ...body, description: `Coffee ${n}` },
    queuedAt: `2026-12-14T10:0${n}:00Z`,
  }
}

function created(q: QueuedAdd): Expense {
  return { ...q.body, id: `srv-${q.tempId}` }
}

describe('flushQueue', () => {
  it('sends in order and returns each server row against its temp id', async () => {
    const sent: string[] = []
    const r = await flushQueue([item(1), item(2), item(3)], async (q) => {
      sent.push(q.tempId)
      return created(q)
    })
    expect(sent).toEqual(['pending-1', 'pending-2', 'pending-3'])
    expect(r.synced.map((s) => [s.item.tempId, s.created.id])).toEqual([
      ['pending-1', 'srv-pending-1'],
      ['pending-2', 'srv-pending-2'],
      ['pending-3', 'srv-pending-3'],
    ])
    expect(r.remaining).toEqual([])
    expect(r.wentOffline).toBe(false)
  })

  it('keeps a refused add with its error and carries on', async () => {
    const r = await flushQueue([item(1), item(2)], async (q) => {
      if (q.tempId === 'pending-1') throw new ApiError(403, 'Viewers can’t add expenses')
      return created(q)
    })
    expect(r.synced.map((s) => s.item.tempId)).toEqual(['pending-2'])
    expect(r.remaining).toEqual([{ ...item(1), error: 'Viewers can’t add expenses' }])
  })

  it('stops at a network failure and keeps the rest, in order, for later', async () => {
    const r = await flushQueue([item(1), item(2), item(3)], async (q) => {
      if (q.tempId === 'pending-2') throw new ApiError(0, 'offline')
      return created(q)
    })
    expect(r.wentOffline).toBe(true)
    expect(r.synced.map((s) => s.item.tempId)).toEqual(['pending-1'])
    expect(r.remaining.map((q) => q.tempId)).toEqual(['pending-2', 'pending-3'])
  })

  it('clears an old refusal when a retry only fails for lack of a network', async () => {
    const r = await flushQueue([{ ...item(1), error: 'old' }], async () => {
      throw new ApiError(0, 'offline')
    })
    expect(r.remaining).toEqual([item(1)])
  })
})

describe('withPending', () => {
  const trip = { id: 't1', expenses: [{ ...body, id: 'e1' }] as Expense[] }

  it('appends this trip’s queued adds once', () => {
    const merged = withPending(trip, [item(1), { ...item(2), tripId: 'other' }])
    expect(merged.expenses.map((e) => e.id)).toEqual(['e1', 'pending-1'])
    expect(withPending(merged, [item(1)]).expenses).toHaveLength(2)
  })

  it('returns the same trip when nothing is queued for it', () => {
    expect(withPending(trip, [])).toBe(trip)
  })
})
