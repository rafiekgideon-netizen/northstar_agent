import { strict as assert } from 'node:assert'
import test from 'node:test'
import { handleAuthCallback } from '@/session/auth-client'

test('Only a single recovery code on a trusted callback is retained in memory, with no credential left in the URL', () => {
  const code = '13579bdf-2468-4000-8000-000000000001'
  const link = 'https://planner.invalid/auth/callback?code=' + code
  function visit(href: string) {
    const url = new URL(href)
    const history = {
      state: {},
      replaceState(_state: unknown, _unused: string, path: string) {
        url.href = new URL(path, url).href
      },
    }
    Object.assign(globalThis, { location: url, history })
    try {
      const result = handleAuthCallback()
      assert.equal(url.search + url.hash, '')
      assert.equal(handleAuthCallback(), null)
      return result
    } finally {
      Reflect.deleteProperty(globalThis, 'location')
      Reflect.deleteProperty(globalThis, 'history')
    }
  }
  assert.deepEqual(visit(link), { type: 'recovery', code })
  for (const href of [
    link.replace('https:', 'http:'),
    link.replace('/auth/callback', '/goal'),
    link.replace(code, 'bad'),
    link + '&code=' + code,
    link + '&type=recovery',
    link + '#token_hash=' + 'f'.repeat(64) + '&type=invite',
    link + '#unexpected',
    link.replace('code=', 'access_token='),
  ]) assert.deepEqual(visit(href), { type: 'invalid' })
})
