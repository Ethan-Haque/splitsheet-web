import { Suspense } from 'react'
import { TripScreen } from '@/components/trip-screen'

// TripScreen reads ?sheet= via useSearchParams, which needs a Suspense
// boundary during prerender.
export default async function TripPage({
  params,
}: {
  params: Promise<{ tripId: string }>
}) {
  const { tripId } = await params
  return (
    <Suspense>
      <TripScreen tripId={tripId} />
    </Suspense>
  )
}
