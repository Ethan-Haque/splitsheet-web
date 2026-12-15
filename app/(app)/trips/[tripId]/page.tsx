import { Suspense } from 'react'
import { TripScreen } from '@/components/trip-screen'

// No trip ids are known at build time. Each one renders on its first visit and
// is then served from the CDN cache: the page holds no trip data, TripScreen
// fetches it on the client.
export function generateStaticParams() {
  return []
}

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
