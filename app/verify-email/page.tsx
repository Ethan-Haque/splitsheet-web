'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { VerifyEmail } from '@/components/verify-email'

/**
 * Outside the (app) gate: whoever opens the link is signed out until it's
 * confirmed. Reads the link's params on the client, so the page prerenders as
 * a static file instead of running a server function on every visit.
 */
export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailFromLink />
    </Suspense>
  )
}

function VerifyEmailFromLink() {
  const params = useSearchParams()
  return <VerifyEmail token={params.get('token')} next={params.get('next')} />
}
