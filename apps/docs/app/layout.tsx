import type { ReactNode } from 'react'
import localFont from 'next/font/local'
import { RootProvider } from 'fumadocs-ui/provider/next'
import type { Metadata } from 'next'
import { StaticSearchDialog } from '@/components/search-dialog'
import './globals.css'

// Self-hosted variable woff2 fonts avoid intermittent Next.js 16.2 Turbopack
// crashes in `next/font/google` ("queries have exactly one entry").
const dmSans = localFont({
  src: './fonts/dm-sans-latin.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-dm-sans',
  display: 'swap',
})

const fraunces = localFont({
  src: './fonts/fraunces-latin.woff2',
  weight: '400 600',
  style: 'normal',
  variable: '--font-fraunces',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    template: '%s | Dyrected Docs',
    default: 'Dyrected Docs',
  },
  description: 'Documentation for Dyrected — the AI-first headless CMS.',
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    shortcut: '/favicon.ico',
  },
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${fraunces.variable}`}
      style={{ fontFamily: 'var(--font-sans, sans-serif)' }}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col" suppressHydrationWarning>
        <RootProvider search={{ SearchDialog: StaticSearchDialog }}>{children}</RootProvider>
      </body>
    </html>
  )
}
