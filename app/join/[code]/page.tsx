import { JoinInvite } from '@/components/join-invite'

export default async function JoinPage({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = await params
  return <JoinInvite code={code} />
}
