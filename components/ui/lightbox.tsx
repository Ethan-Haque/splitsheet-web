'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

/**
 * Full-size image viewer over a native <dialog>, reusing the same
 * showModal focus-trap / Escape / backdrop pattern as confirm-dialog.
 */
export function Lightbox({
  src,
  alt,
  onClose,
}: {
  src: string
  alt: string
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        // Clicks on the backdrop land on the <dialog> element itself.
        if (e.target === ref.current) onClose()
      }}
      className="m-auto max-h-[90vh] max-w-[90vw] rounded-lg bg-transparent p-0 backdrop:bg-black/70"
    >
      <div className="relative">
        {/* A user-uploaded image of unknown dimensions — a plain img, sized to
            fit the viewport, rather than the layout-constrained next/image. */}
        <img
          src={src}
          alt={alt}
          className="max-h-[85vh] max-w-[85vw] rounded-lg object-contain"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-md bg-black/50 text-white transition-colors hover:bg-black/70"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </dialog>
  )
}
