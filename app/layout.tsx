import { existsSync, readFileSync } from 'node:fs'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import Provider from '@/session/Provider'
import { fonts } from '@/ui/fonts'
import './globals.css'
import '../src/session/access.css'

export const metadata: Metadata = {
  title: 'NORTHSTAR 27',
  robots: { index: false, follow: false, noarchive: true },
  referrer: 'no-referrer',
  description: 'Plan today. Track paid recurring revenue and active clients throughout 2027.',
  icons: { icon: '/icons/favicon.ico' },
}
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#050608',
  colorScheme: 'dark',
}
export default function Layout({ children }: { children: ReactNode }) {
  // This identifier is public. Compare it with the controlling worker after
  // hydration so a still-open tab never claims a newer shell is its own.
  const stamp = process.env.NODE_ENV === 'production' && existsSync('.next/BUILD_ID')
    ? readFileSync('.next/BUILD_ID', 'utf8').trim()
    : 'development'
  return (
    <html lang="en-ZA" data-theme="dark" className={fonts}>
      <head>
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
        <meta name="northstar-build" content={stamp} />
        <script dangerouslySetInnerHTML={{ __html: `
          if (['/goal/', '/plan/', '/plan/month/', '/plan/year/', '/budget/', '/board/'].includes(location.pathname)) {
            history.replaceState(history.state, '', location.pathname.slice(0, -1) + location.search + location.hash)
          }
        ` }} />
      </head>
      <body>
        <Provider>{children}</Provider>
      </body>
    </html>
  )
}
