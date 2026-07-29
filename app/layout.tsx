import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { Providers } from '@/components/providers'
import { THEME_STORAGE_KEY } from '@/lib/theme-store'
import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

// Lets the bottom tab bar pad itself past the home-indicator area on iOS
// (env(safe-area-inset-bottom) is 0 without viewport-fit=cover).
export const viewport: Viewport = {
  viewportFit: 'cover',
}

export const metadata: Metadata = {
  title: 'Splitsheet',
  description:
    'Split trip expenses with friends — a spreadsheet-style ledger with per-person tabs, balances, and a settle-up plan.',
}

// Runs before first paint so the persisted (or OS) theme is applied to <html>
// synchronously — no light-mode flash before the ThemeProvider hydrates. Reads
// the same key the provider writes, so the two cannot drift apart.
const themeScript = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');var d=t==='dark'||((!t||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      // The pre-paint script sets the `dark` class, which the server markup
      // can't know about — silence the resulting className mismatch warning.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
