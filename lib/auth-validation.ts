/**
 * Client-side checks for the sign-in, sign-up and password forms. They catch
 * mistakes before a round trip; the API re-checks everything and stays the
 * authority. Password rules and wording mirror `newPasswordSchema` in the
 * backend's `src/auth/routes.ts`; change both together.
 */

export type FieldErrors = Partial<Record<string, string>>

export type PasswordRule = {
  id: 'length' | 'letter' | 'number' | 'special'
  /** Checklist wording, read as "At least 8 characters" etc. */
  label: string
  /** The API's message when this rule fails. */
  message: string
  test: (password: string) => boolean
}

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 200

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'length',
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    test: (p) => p.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: 'letter',
    label: 'A letter',
    message: 'Password must include a letter',
    test: (p) => /[A-Za-z]/.test(p),
  },
  {
    id: 'number',
    label: 'A number',
    message: 'Password must include a number',
    test: (p) => /[0-9]/.test(p),
  },
  {
    id: 'special',
    label: 'A special character (like ! or -)',
    message: 'Password must include a special character',
    test: (p) => /[^A-Za-z0-9]/.test(p),
  },
]

/** Same shape check the browser's `type="email"` does, minus its bubble. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function emailError(email: string): string | undefined {
  const value = email.trim()
  if (!value) return 'Enter your email'
  if (!EMAIL_PATTERN.test(value) || value.length > 254) return 'Enter a valid email'
  return undefined
}

/** The first rule a new password breaks, worded as the API would. */
export function newPasswordError(password: string): string | undefined {
  if (!password) return 'Choose a password'
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password must be at most ${PASSWORD_MAX_LENGTH} characters`
  }
  return PASSWORD_RULES.find((rule) => !rule.test(password))?.message
}

export function confirmError(password: string, confirm: string): string | undefined {
  if (!confirm) return 'Re-enter your password'
  if (confirm !== password) return "Passwords don't match"
  return undefined
}

function compact(errors: FieldErrors): FieldErrors {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v !== undefined))
}

export function validateSignIn(input: { email: string; password: string }): FieldErrors {
  return compact({
    email: emailError(input.email),
    // Login deliberately checks no rules: older accounts may predate them.
    password: input.password ? undefined : 'Enter your password',
  })
}

export function validateSignUp(input: {
  displayName: string
  email: string
  password: string
  confirm: string
}): FieldErrors {
  const name = input.displayName.trim()
  return compact({
    displayName: !name
      ? 'Enter your name'
      : name.length > 100
        ? 'Name must be at most 100 characters'
        : undefined,
    email: emailError(input.email),
    password: newPasswordError(input.password),
    confirm: confirmError(input.password, input.confirm),
  })
}

export function validateNewPassword(input: { password: string; confirm: string }): FieldErrors {
  return compact({
    password: newPasswordError(input.password),
    confirm: confirmError(input.password, input.confirm),
  })
}
