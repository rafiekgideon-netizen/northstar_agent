import type { NextConfig } from 'next'
const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  experimental: { cpus: 1, webpackBuildWorker: true, webpackMemoryOptimizations: true },
  webpack(config) {
    config.resolve.extensionAlias = { '.js': ['.ts', '.tsx', '.js'] }
    return config
  },
  async headers() {
    return [
      { source: '/auth/callback', headers: [{ key: 'Cache-Control', value: 'private, no-store, max-age=0' }] },
      { source: '/reader/:file(.*\\.wasm)', headers: [{ key: 'Content-Type', value: 'application/wasm' }] },
      {
        source: '/reader/:file(.*\\.mjs)',
        headers: [{ key: 'Content-Type', value: 'text/javascript; charset=utf-8' }],
      },
      {
        source: '/manifest.webmanifest',
        headers: [{ key: 'Content-Type', value: 'application/manifest+json' }],
      },
      { source: '/sw.js', headers: [{ key: 'Service-Worker-Allowed', value: '/' }] },
      ...['/sw.js', '/shell-release.js'].map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      })),
      {
        source: '/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          ...(process.env.NODE_ENV === 'production'
            ? [
                {
                  key: 'Content-Security-Policy',
                  value:
                    "default-src 'self'; connect-src 'self' blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
                },
              ]
            : []),
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
        ],
      },
    ]
  },
}
export default config
