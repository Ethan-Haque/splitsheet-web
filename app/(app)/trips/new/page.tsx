'use client'

import { useRouter } from 'next/navigation'
import { CreateTripSheet } from '@/components/create-trip-sheet'
import { tripPath } from '@/lib/routes'
import { usePageRouter, useSettlePageTransition } from '@/lib/page-transition'

export default function NewTripPage() {
  const router = useRouter()
  const pageRouter = usePageRouter()
  useSettlePageTransition()
  return (
    <CreateTripSheet
      // replace() so Back from the fresh trip skips the submitted form.
      onCreated={(tripId) => router.replace(tripPath(tripId))}
      onCancel={() => pageRouter.push('/')}
    />
  )
}
