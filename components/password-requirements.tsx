import { Check, Circle } from 'lucide-react'
import { PASSWORD_RULES } from '@/lib/auth-validation'
import { cn } from '@/lib/utils'

/**
 * Live checklist under a new-password input. Each rule ticks as it's met, so
 * the requirements stay visible after the placeholder is gone. Rules not yet
 * met turn red once `showMissing` is set (after a submit attempt), rather than
 * scolding someone who has typed one character.
 */
export function PasswordRequirements({
  password,
  showMissing = false,
}: {
  password: string
  showMissing?: boolean
}) {
  return (
    <ul className="flex flex-col gap-0.5" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password)
        const Icon = met ? Check : Circle
        return (
          <li
            key={rule.id}
            className={cn(
              'flex items-center gap-1.5',
              met ? 'text-primary' : showMissing ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            <Icon aria-hidden className={cn('size-3 shrink-0', !met && 'size-2.5')} />
            <span>
              {rule.label}
              <span className="sr-only">{met ? ' (done)' : ' (missing)'}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
