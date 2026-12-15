import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { Providers } from '@/components/providers'
import { THEME_STORAGE_KEY } from '@/lib/theme-key'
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
  // The browser chrome around an installed app: the brand green on light, the dark background on dark.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#15803d' },
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
  ],
}

export const metadata: Metadata = {
  title: 'Splitsheet',
  description:
    'Split trip expenses with friends — a spreadsheet-style ledger with per-person tabs, balances, and a settle-up plan.',
  appleWebApp: { capable: true, title: 'Splitsheet', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
}

// Runs before first paint so the persisted (or OS) theme is applied to <html>
// synchronously — no light-mode flash before the ThemeProvider hydrates. Reads
// the same key the provider writes, so the two cannot drift apart.
//
// The key is JSON.stringify'd rather than dropped between bare quotes: this is
// a Server Component, and interpolating a value that is not a plain string here
// is silent — it stringifies to something unquotable and breaks the whole
// script. See the note in lib/theme-key.ts.
const themeScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});var d=t==='dark'||((!t||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`

// Every screen's first request goes to the API, on its own origin. Opening the
// connection (DNS, TCP, TLS) while the JS downloads takes that off the first
// fetch. use-credentials matches how lib/api.ts fetches (credentials:
// 'include'); a preconnect in the other mode would not be reused.
const API_ORIGIN = process.env.NEXT_PUBLIC_API_URL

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
      <head>
        {API_ORIGIN && <link rel="preconnect" href={API_ORIGIN} crossOrigin="use-credentials" />}
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
