import { describe, expect, it } from 'vitest'
import {
  emailError,
  newPasswordError,
  PASSWORD_RULES,
  validateNewPassword,
  validateSignIn,
  validateSignUp,
} from '@/lib/auth-validation'

const good = {
  displayName: 'Ada',
  email: 'ada@example.com',
  password: 'pass-word1',
  confirm: 'pass-word1',
}

describe('emailError', () => {
  it('accepts ordinary addresses, ignoring surrounding spaces', () => {
    expect(emailError('ada@example.com')).toBeUndefined()
    expect(emailError('  Ada@Example.com ')).toBeUndefined()
  })

  it('asks for a missing email and flags a malformed one', () => {
    expect(emailError('')).toBe('Enter your email')
    expect(emailError('   ')).toBe('Enter your email')
    expect(emailError('ada')).toBe('Enter a valid email')
    expect(emailError('ada@example')).toBe('Enter a valid email')
    expect(emailError('a da@example.com')).toBe('Enter a valid email')
  })
})

describe('newPasswordError', () => {
  it('reports the first rule broken, in the API wording', () => {
    expect(newPasswordError('')).toBe('Choose a password')
    expect(newPasswordError('a1!')).toBe('Password must be at least 8 characters')
    expect(newPasswordError('12345678!')).toBe('Password must include a letter')
    expect(newPasswordError('password!')).toBe('Password must include a number')
    expect(newPasswordError('password1')).toBe('Password must include a special character')
    expect(newPasswordError('x'.repeat(199) + '1!')).toBe('Password must be at most 200 characters')
  })

  it('accepts a password meeting every rule, spaces counting as special', () => {
    expect(newPasswordError('password-123')).toBeUndefined()
    expect(newPasswordError('correct horse 1')).toBeUndefined()
  })

  it('has a checklist entry per rule', () => {
    expect(PASSWORD_RULES.map((r) => r.id)).toEqual(['length', 'letter', 'number', 'special'])
    expect(PASSWORD_RULES.every((r) => r.test('pass-word1'))).toBe(true)
  })
})

describe('validateSignUp', () => {
  it('passes a complete form', () => {
    expect(validateSignUp(good)).toEqual({})
  })

  it('flags every problem at once', () => {
    expect(
      validateSignUp({
        displayName: '  ',
        email: 'nope',
        password: 'short',
        confirm: '',
      }),
    ).toEqual({
      displayName: 'Enter your name',
      email: 'Enter a valid email',
      password: 'Password must be at least 8 characters',
      confirm: 'Re-enter your password',
    })
  })

  it('catches a mismatched confirmation', () => {
    expect(validateSignUp({ ...good, confirm: 'pass-word2' })).toEqual({
      confirm: "Passwords don't match",
    })
  })
})

describe('validateSignIn', () => {
  it('only requires a password, not the sign-up rules', () => {
    expect(validateSignIn({ email: 'ada@example.com', password: 'abc' })).toEqual({})
    expect(validateSignIn({ email: '', password: '' })).toEqual({
      email: 'Enter your email',
      password: 'Enter your password',
    })
  })
})

describe('validateNewPassword', () => {
  it('checks the rules and the confirmation', () => {
    expect(validateNewPassword({ password: 'pass-word1', confirm: 'pass-word1' })).toEqual({})
    expect(validateNewPassword({ password: 'password', confirm: 'password' })).toEqual({
      password: 'Password must include a number',
    })
  })
})
