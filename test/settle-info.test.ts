import { describe, expect, it } from 'vitest'
import { sinceLabel } from '@/lib/settle-info'

describe('sinceLabel', () => {
  const now = Date.parse('2026-12-14T12:00:00Z')
  it('reads as minutes, then hours', () => {
    expect(sinceLabel('2026-12-14T11:59:40Z', now)).toBe('just now')
    expect(sinceLabel('2026-12-14T11:35:00Z', now)).toBe('25m ago')
    expect(sinceLabel('2026-12-14T09:00:00Z', now)).toBe('3h ago')
  })
})
