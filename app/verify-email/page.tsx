import { VerifyEmail } from '@/components/verify-email'

/** Outside the (app) gate: whoever opens the link is signed out until it's confirmed. */
export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; next?: string }>
}) {
  const { token, next } = await searchParams
  return <VerifyEmail token={token ?? null} next={next ?? null} />
}
