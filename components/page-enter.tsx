'use client'

import { useState } from 'react'

/**
 * Fades a page in when its route segment mounts (rendered from template.tsx,
 * which remounts per segment). This is what animates Back/Forward between
 * pages: a popstate navigation can't be wrapped in a View Transition reliably,
 * because the router may commit the new page before the old one is captured.
 *
 * Navigations that already run a View Transition skip it, or the page would
 * fade in twice. That is decided once, at mount: gating it in CSS on the
 * transition's attribute would restart the animation when the attribute is
 * removed.
 */
export function PageEnter({ children }: { children: React.ReactNode }) {
  const [animate] = useState(
    () =>
      typeof document === 'undefined' ||
      !document.documentElement.hasAttribute('data-view-transition'),
  )
  return <div className={animate ? 'page-enter flex flex-1 flex-col' : 'flex flex-1 flex-col'}>{children}</div>
}
