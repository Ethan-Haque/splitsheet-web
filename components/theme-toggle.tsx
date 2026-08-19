'use client'

import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTheme } from '@/lib/theme-store'

/**
 * Header affordance that flips between light and dark, pinning the choice.
 *
 * Which icon shows is decided by CSS, not by `resolvedTheme`. The provider has
 * to report 'light' on its first render to match the server-rendered HTML, so
 * reading it here would render a Moon to a dark-mode user and swap it on
 * hydration — on a page the pre-paint script already painted dark. The `dark`
 * class that script sets is on <html> before first paint, so the `dark:`
 * variants below are correct immediately and cannot disagree with the server.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { toggle } = useTheme()

  return (
    <button
      type="button"
      onClick={toggle}
      // Static, because a state-dependent name would hit the same hydration
      // mismatch the icons above avoid.
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
        className,
      )}
    >
      <Moon className="size-4 dark:hidden" aria-hidden />
      <Sun className="hidden size-4 dark:block" aria-hidden />
    </button>
  )
}
