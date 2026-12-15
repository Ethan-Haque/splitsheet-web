import { JoinInvite } from '@/components/join-invite'

// No codes are known at build time. Each one renders on its first visit and is
// then served from the CDN cache: the page holds no data, JoinInvite fetches
// the invite on the client.
export function generateStaticParams() {
  return []
}

export default async function JoinPage({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = await params
  return <JoinInvite code={code} />
}
