'use client'
import { Brand } from '@/ui/PillarIcon'
import Link from 'next/link'
export default function ErrorView({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="recovery panel stack">
      <Brand />
      <h1>Couldn’t open this view</h1>
      <p>Try again before reloading. A reload closes open drafts and clears the temporary sample.</p>
      <button className="btn primary" onClick={reset}>
        Try again
      </button>
      <Link className="btn" href="/">
        Return to Today
      </Link>
    </main>
  )
}
