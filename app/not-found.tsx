import { Brand } from '@/ui/PillarIcon'
import Link from 'next/link'
export default function NotFound() {
  return (
    <main className="recovery panel stack">
      <Brand />
      <h1>Page unavailable</h1>
      <p>This address doesn’t match a planner view. Choose where to continue.</p>
      <Link className="btn primary" href="/">
        Go to Today
      </Link>
      <Link className="btn" href="/goal">
        Open Goal
      </Link>
    </main>
  )
}
