'use client'

import type { ComponentProps } from 'react'
import NextLink from 'next/link'
import { usePageRouter } from '@/lib/page-transition'

/**
 * A next/link that cross-fades into its page. Modified and middle clicks, and
 * links that open elsewhere, keep the browser's own behaviour.
 */
export function TransitionLink({
  href,
  replace,
  onClick,
  ...props
}: Omit<ComponentProps<typeof NextLink>, 'href'> & { href: string }) {
  const router = usePageRouter()
  return (
    <NextLink
      href={href}
      replace={replace}
      {...props}
      onClick={(e) => {
        onClick?.(e)
        if (
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey ||
          (props.target && props.target !== '_self')
        ) {
          return
        }
        // next/link skips its own navigation once the click is prevented.
        e.preventDefault()
        if (replace) router.replace(href)
        else router.push(href)
      }}
    />
  )
}
