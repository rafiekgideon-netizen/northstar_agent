// Only the same-origin server handles the Supabase session cookies.
// Keep the one-time code or hash in memory until the user explicitly sets a password.
type Verification = 'invite' | 'recovery'
export type PasswordProof = { type: Verification; tokenHash: string } | { type: 'recovery'; code: string }
export type CallbackResult = PasswordProof | { type: 'invalid' }
type Action =
  | { action: 'login'; email: string; password: string }
  | { action: 'refresh' | 'logout' }
  | { action: 'recover'; email: string }
  | ({ action: 'confirm'; password: string } & PasswordProof)

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/
export const logoutKey = 'ns27:logout-pending'

export function handleAuthCallback(): CallbackResult | null {
  const { hash, search } = location
  const fragment = new URLSearchParams(hash.slice(1))
  const query = new URLSearchParams(search)
  const credential = (key: string) => /^(?:(?:\w+_)?token(?:_hash)?|type|error(?:_\w+)?|code)$/i.test(key)
  if (![...fragment.keys(), ...query.keys()].some(credential) &&
      !(location.pathname === '/auth/callback' && (location.hash || location.search))) return null
  history.replaceState(history.state, '', location.pathname)
  if (location.pathname !== '/auth/callback' || !trustedTransport()) return { type: 'invalid' }
  const code = query.get('code')
  if (!hash && code && uuid.test(code) && search === '?code=' + code) return { type: 'recovery', code }
  const token = fragment.get('token_hash')
  const type = fragment.get('type')
  if (
    !search &&
    fragment.size === 2 &&
    token && /^[a-zA-Z0-9_-]{24,512}$/.test(token) &&
    (type === 'invite' || type === 'recovery')
  ) return { type, tokenHash: token }
  return { type: 'invalid' }
}

export function trustedTransport() {
  return location.protocol === 'https:' ||
    (location.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname))
}

class AuthFailure extends Error {
  constructor(readonly status: number) {
    super('Planner access could not be confirmed.')
  }
}

async function send(body: Action): Promise<{ ownerId?: string; remote?: boolean }> {
  if (!trustedTransport() || !navigator.onLine) throw new AuthFailure(503)
  if (body.action !== 'logout' && body.action !== 'recover' && localStorage.getItem(logoutKey) === 'yes')
    throw new AuthFailure(401)
  const response = await fetch('/api/auth', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', 'X-Northstar': '1' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new AuthFailure(response.status)
  if (response.redirected || !/^application\/json(?:;|$)/i.test(response.headers.get('content-type') ?? ''))
    throw new AuthFailure(401)
  const result = await response.json()
  if (result?.ok !== true) throw new AuthFailure(401)
  if (body.action === 'login') {
    if (typeof result.ownerId !== 'string' || !uuid.test(result.ownerId)) throw new AuthFailure(401)
    return { ownerId: result.ownerId }
  }
  return body.action === 'logout' ? { remote: result.remote === true } : {}
}

// Serialize session rotations and sign-outs across tabs on supported browsers.
function serial<T>(run: () => Promise<T>): Promise<T> {
  return navigator.locks
    ? navigator.locks.request('ns27:auth', { signal: AbortSignal.timeout(30000) }, run)
    : run()
}
const auth = (body: Action) => serial(() => send(body))

export const login = (email: string, password: string) => auth({ action: 'login', email, password })
// Clear the hold under the same lock as the cookie mutation. A second tab
// finishing the same sign-out must never sign out a later session.
export const logout = (holdStored = true) =>
  serial(async () => {
    if (holdStored && localStorage.getItem(logoutKey) !== 'yes') return false
    const ended = await send({ action: 'logout' })
    if (holdStored) localStorage.removeItem(logoutKey)
    return ended.remote === true
  })
export const requestPasswordRecovery = (email: string) => auth({ action: 'recover', email })
export const confirmPassword = (proof: PasswordProof, password: string) =>
  auth({ action: 'confirm', ...proof, password })

let refreshing: Promise<void> | undefined
export function refreshSession() {
  refreshing ??= auth({ action: 'refresh' }).then(() => undefined).finally(() => { refreshing = undefined })
  return refreshing
}
