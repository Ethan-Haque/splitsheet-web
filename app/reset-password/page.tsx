'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { ResetPassword } from '@/components/password-reset'

/**
 * Reads the token on the client, so the page prerenders as a static file
 * instead of running a server function on every visit.
 */
export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordFromLink />
    </Suspense>
  )
}

function ResetPasswordFromLink() {
  const params = useSearchParams()
  return <ResetPassword token={params.get('token')} />
}
