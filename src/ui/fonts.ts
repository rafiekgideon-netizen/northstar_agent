import localFont from 'next/font/local'
const inter = localFont({
  src: './fonts/inter.woff2',
  weight: '100 900',
  variable: '--inter',
  display: 'swap',
})
const space = localFont({
  src: './fonts/space.woff2',
  weight: '300 700',
  variable: '--space',
  display: 'swap',
})
const mono = localFont({ src: './fonts/mono.woff2', weight: '100 800', variable: '--jet', display: 'swap' })
export const fonts = [inter.variable, space.variable, mono.variable].join(' ')
