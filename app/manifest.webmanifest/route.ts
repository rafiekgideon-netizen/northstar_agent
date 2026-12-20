import manifest from '@/shell/manifest'

// Own the link in the layout. Next's automatic metadata link otherwise omits
// use-credentials on a non-Vercel private site.
export const dynamic = 'force-static'
export function GET() {
  return new Response(JSON.stringify(manifest()), {
    headers: { 'Content-Type': 'application/manifest+json' },
  })
}
