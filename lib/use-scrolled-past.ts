'use client'

import { useCallback } from 'react'

/**
 * Reports whether the sheet has been scrolled far enough to swap a header for a
 * compact bar. The caller owns the state (see lib/sheet-chrome.tsx) so a sheet
 * swap re-attaches the listener without the arriving header replaying its fold.
 *
 * Two thresholds, not one, and the gap between them must exceed the height the
 * collapse removes. Folding the header shortens the content above the reading
 * position; scroll anchoring compensates by pulling the container up by the
 * same distance, which walks it straight back across a single trigger point and
 * oscillates. With a gap, an anchoring adjustment can never re-cross the line
 * that caused it. Sticky does not help: a stuck header still holds its slot in
 * flow, so shrinking it moves the container all the same.
 */
export function useScrolledPast(
  collapseAt: number,
  expandAt: number,
  setPast: React.Dispatch<React.SetStateAction<boolean>>,
): React.RefCallback<HTMLElement> {
  return useCallback(
    (node: HTMLElement | null) => {
      if (!node) return
      // <main> is the screen's only scroll container, and the sticky elements
      // this drives resolve their top offsets against it too.
      const root = node.closest('main')
      if (!root) return

      const read = () =>
        setPast((prev) => {
          const y = root.scrollTop
          if (y > collapseAt) return true
          if (y < expandAt) return false
          return prev // between the two: hold, so neither edge can flip it
        })

      // Corrects a value carried in from the previous sheet: a shorter sheet
      // makes the browser clamp scrollTop on insert, and the header should
      // genuinely re-expand when that happens.
      read()
      root.addEventListener('scroll', read, { passive: true })
      return () => root.removeEventListener('scroll', read)
    },
    [collapseAt, expandAt, setPast],
  )
}

/**
 * Resolves a CSS length custom property to pixels by letting the browser
 * compute it, rather than reparsing the declared value here. The property is
 * authored in rem, so any arithmetic on its own would silently assume a 16px
 * root and drift the moment someone raises their browser's font size.
 */
function resolvePx(root: Element, cssVar: string): number {
  const probe = document.createElement('div')
  probe.style.cssText = `position:absolute;visibility:hidden;height:var(${cssVar})`
  root.appendChild(probe)
  const px = probe.getBoundingClientRect().height
  probe.remove()
  return px
}

/**
 * Reports whether a sentinel has scrolled up past the top of its scroll
 * container, for affordances that restyle a sticky element once it detaches.
 *
 * Only safe against the oscillation above because its callers change colour,
 * not height. Anything that reflows the page belongs on `useScrolledPast`.
 *
 * `topInsetVar` names the custom property the sticky element's `top` resolves
 * against, sampled once from the same cascade the element sees, so the styling
 * cannot flip at a different line than the one it parks on.
 *
 * Place the sentinel *above* the sticky element — one inside it sticks too, and
 * never crosses.
 */
export function useStuckAgainstTop(
  topInsetVar: string,
  setStuck: React.Dispatch<React.SetStateAction<boolean>>,
): React.RefCallback<HTMLElement> {
  return useCallback(
    (node: HTMLElement | null) => {
      if (!node) return
      const root = node.closest('main')
      if (!root) return
      const inset = resolvePx(root, topInsetVar)

      // An observer cannot report before the first paint, so seed the answer
      // from layout the way useScrolledPast's read() does. Without this the
      // strip paints a frame on the wrong side of the line whenever mounting
      // moved it — a shorter sheet clamping scrollTop, say — and then fades.
      setStuck(
        node.getBoundingClientRect().top < root.getBoundingClientRect().top + inset,
      )

      const observer = new IntersectionObserver(
        ([entry]) => {
          // Measured against rootBounds rather than isIntersecting: the sentinel
          // also stops intersecting when it falls off the *bottom*, which is not
          // the same thing as having been scrolled past.
          setStuck(entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0))
        },
        {
          root,
          // Pulls the root's top edge down to where the element parks, so
          // rootBounds already describes the line we care about.
          rootMargin: `-${inset}px 0px 0px 0px`,
        },
      )
      observer.observe(node)
      return () => observer.disconnect()
    },
    [topInsetVar, setStuck],
  )
}
