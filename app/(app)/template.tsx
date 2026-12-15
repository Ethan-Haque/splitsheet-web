import { PageEnter } from '@/components/page-enter'

// Remounts on each page of the signed-in app (dashboard, trip, new trip), so
// every arrival fades in. Query-string changes within a page don't remount it.
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <PageEnter>{children}</PageEnter>
}
