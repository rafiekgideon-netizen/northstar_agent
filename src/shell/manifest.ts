import type { MetadataRoute } from 'next'

const paths = (['any', 'maskable', 'monochrome'] as const).flatMap((purpose) =>
  [192, 512].map((size) => ({
    src: `/icons/${purpose}-${size}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png',
    purpose,
  })),
)

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'NORTHSTAR 27',
    short_name: 'NORTHSTAR 27',
    description: 'Plan the day and track paid recurring revenue and active clients for 2027.',
    lang: 'en-ZA',
    categories: ['productivity'],
    display: 'standalone',
    start_url: '/',
    scope: '/',
    background_color: '#050608',
    theme_color: '#050608',
    icons: paths,
    shortcuts: [
      { name: '+ Log MRR', url: '/?launch=mrr' },
      { name: '+ Expense', url: '/?launch=expense' },
      { name: '+ Quick Capture', url: '/?launch=capture' },
      { name: 'Today', url: '/' },
      { name: 'Vision Board', url: '/board' },
    ],
  }
}
