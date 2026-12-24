import type { ReactNode } from 'react'
import { DM_Sans, Fraunces } from 'next/font/google'
import { RootProvider } from 'fumadocs-ui/provider/next'
import type { Metadata } from 'next'
import { StaticSearchDialog } from '@/components/search-dialog'
import './globals.css'

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
})

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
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
