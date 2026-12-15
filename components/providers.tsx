'use client'

import { ConfirmProvider } from '@/components/ui/confirm-dialog'
import { ServiceWorkerRegistration } from '@/components/service-worker'
import { ToastProvider } from '@/components/ui/toast'
import { AuthProvider } from '@/lib/auth-store'
import { ThemeProvider } from '@/lib/theme-store'

/** App-wide providers, mounted once in the root layout so every route —
    including the signed-out join page — shares one auth state. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>{children}</AuthProvider>
          <ServiceWorkerRegistration />
        </ConfirmProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}
