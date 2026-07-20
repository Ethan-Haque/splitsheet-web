'use client'

import { useCallback } from 'react'

/**
 * Reports whether the sheet has been scrolled far enough to swap a header for a
 * compact bar.
 *
 * The caller owns the state (see lib/sheet-chrome.tsx). This hook only attaches
 * the listener, so a sheet swap re-attaches without resetting the answer to
 * false and making the arriving header replay its fold.
 *
 * Two thresholds, not one, and they must straddle a gap wider than the height
 * the collapse itself removes. Folding a header shortens the content above the
 * reading position, and scroll anchoring answers by pulling the container up by
 * the same distance to keep the visible rows still — which walks the container
 * straight back across a single trigger point, re-expands, re-grows, and
 * oscillates. A fast fling that stops inside that band settles on whichever
 * side it happened to land, so the header sometimes stays folded at the top.
 * With a gap, an anchoring adjustment can never re-cross the line that caused
 * it. Sticky positioning does not help here: a stuck header still holds a slot
 * in flow above the viewport, so shrinking it moves the container all the same.
 *
 * Reads scrollTop rather than observing a sentinel because the guarantee that
 * matters is the absolute one — at the top of the sheet the header is open, on
 * every frame, whatever the scroll did on the way there.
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
 * Reports whether a sentinel element has scrolled up past the top of its scroll
 * container — for affordances that style a sticky element once it detaches.
 *
 * The caller owns the state (see lib/sheet-chrome.tsx), which matters more here
 * than for useScrolledPast: an IntersectionObserver cannot report before the
 * first paint, so a hook that reset on unmount would leave the arriving strip
 * translucent for a frame with ledger rows showing through, then fade it.
 *
 * Safe against the feedback above only because its callers change colour, not
 * height. Anything that reflows the page belongs on `useScrolledPast`.
 *
 * `topInsetVar` names the custom property the sticky element's CSS `top`
 * resolves against, and is read from the same cascade the element itself sees,
 * so the styling cannot flip at a different line than the one it parks on. It
 * is sampled once, when the sentinel mounts.
 *
 * Callers must place the sentinel *above* the sticky element. A sentinel inside
 * it sticks too, and never crosses.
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
