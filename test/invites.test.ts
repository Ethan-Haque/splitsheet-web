import { describe, expect, it } from 'vitest'
import { expiryLabel, parseInviteInput } from '@/lib/invites'

const NOW = new Date('2026-07-20T12:00:00Z').getTime()
const inDays = (n: number) => new Date(NOW + n * 86_400_000).toISOString()

describe('parseInviteInput', () => {
  it('pulls the code out of a pasted link', () => {
    expect(parseInviteInput('https://splitsheet.app/join/aBc-123_x')).toBe('aBc-123_x')
    expect(parseInviteInput('/join/aBc-123_x')).toBe('aBc-123_x')
  })

  it('accepts a bare code, trimmed', () => {
    expect(parseInviteInput('  aBc-123_x  ')).toBe('aBc-123_x')
  })
})

describe('expiryLabel', () => {
  it('counts whole days remaining', () => {
    expect(expiryLabel(inDays(27), NOW)).toBe('Link expires in 27 days')
    expect(expiryLabel(inDays(1), NOW)).toBe('Link expires tomorrow')
  })

  it('rounds a partial day up', () => {
    expect(expiryLabel(inDays(6.5), NOW)).toBe('Link expires in 7 days')
  })

  it('does not promise a full day it may not have', () => {
    expect(expiryLabel(inDays(0.4), NOW)).toBe('Link expires within a day')
  })

  it('says nothing about links that never expire', () => {
    expect(expiryLabel(null, NOW)).toBeNull()
  })
})
