import { PageEnter } from '@/components/page-enter'

// Fades in the top-level pages: the app, join links, and the password and
// email-verification screens.
export default function RootTemplate({ children }: { children: React.ReactNode }) {
  return <PageEnter>{children}</PageEnter>
}
