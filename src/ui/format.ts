import type { DateKey } from '@/types/planner'
export function money(cents: number) {
  const whole = Math.floor(Math.abs(cents) / 100)
    .toLocaleString('en-US')
    .replaceAll(',', ' ')
  const tail = Math.abs(cents) % 100
  return (cents < 0 ? '−' : '') + 'R' + whole + (tail ? '.' + String(tail).padStart(2, '0') : '')
}
export function prettyDate(day: DateKey) {
  return new Date(day + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Africa/Johannesburg',
  })
}
export const clock = (minutes: number) =>
  [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':')
export const localDate = (instant: string) =>
  new Date(Date.parse(instant) + 7200000).toISOString().slice(0, 10)
export const fullDate = (day: string) =>
  new Date(day + 'T12:00:00Z').toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Johannesburg',
  })
export const sastTime = (instant: string) =>
  new Date(Date.parse(instant) + 7200000).toISOString().slice(11, 16)
