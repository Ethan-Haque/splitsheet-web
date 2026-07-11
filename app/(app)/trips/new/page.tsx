'use client'

import { useRouter } from 'next/navigation'
import { CreateTripSheet } from '@/components/create-trip-sheet'
import { tripPath } from '@/lib/routes'

export default function NewTripPage() {
  const router = useRouter()
  return (
    <CreateTripSheet
      // replace() so Back from the fresh trip skips the submitted form.
      onCreated={(tripId) => router.replace(tripPath(tripId))}
      onCancel={() => router.push('/')}
    />
  )
}
