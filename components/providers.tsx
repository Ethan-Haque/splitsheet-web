'use client'

import { ConfirmProvider } from '@/components/ui/confirm-dialog'
import { ToastProvider } from '@/components/ui/toast'
import { AuthProvider } from '@/lib/auth-store'

/** App-wide providers, mounted once in the root layout so every route —
    including the signed-out join page — shares one auth state. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>{children}</AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  )
}
