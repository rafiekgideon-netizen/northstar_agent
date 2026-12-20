'use client'
import { useState, useRef, useEffect, type ReactNode, type FormEvent, type ComponentType } from 'react'
import {
  handleAuthCallback,
  login,
  logout,
  logoutKey,
  confirmPassword,
  requestPasswordRecovery,
  trustedTransport,
  refreshSession,
  type CallbackResult,
} from './auth-client'
import { devicePreview } from './deployment'
import { Wordmark } from '@/ui/PillarIcon'
import { cleanupTemporaryDatabases } from '@/features/recovery/temporary'
import { openDurable, compareLink, importLocal, type DurableRepository, type LinkComparison } from './durable'
import { syncNow } from './sync'

const key = 'ns27:account'
const unconfirmed = 'Locked on this device. Account sign-out is unconfirmed. Reconnect to finish signing out.'
const logoutMessage = (remote: boolean) => remote
  ? 'Signed out of the planner. Saved records stay in this browser.'
  : 'Planner locked. No active session could be confirmed. Check your sessions before using a shared device.'
type Screen = 'boot' | 'locked' | 'forgot' | 'login' | 'invite' | 'recovery' | 'compare' | 'unavailable'
type Pair = { local: DurableRepository; linked: DurableRepository; comparison: LinkComparison }
export type AccessActions = { connect: () => void; signOut: () => void }
class AccessDenied extends Error {}
async function principal() {
  const check = () =>
    fetch('/api/planner?action=account', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'X-Northstar': '1' },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
  let response = await check()
  if (response.status === 401) {
    await refreshSession().catch(() => null)
    response = await check()
  }
  if ([401, 403].includes(response.status) || response.redirected) throw new AccessDenied()
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw Error()
  const { ownerId } = await response.json()
  if (typeof ownerId !== 'string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/.test(ownerId)) throw Error()
  return ownerId
}
let callback: Promise<CallbackResult | null> | undefined
function landing() {
  // Strict-mode remounts must see the same in-memory result after URL cleanup.
  callback ??= Promise.resolve(handleAuthCallback())
  return callback
}

export function Access({
  children,
  content: Content,
}: {
  children: ReactNode
  content: ComponentType<{ personal: DurableRepository; actions: AccessActions; children: ReactNode }>
}) {
  const [step, view] = useState<Screen>('boot')
  const [repo, attach] = useState<DurableRepository | null>(null)
  const [note, say] = useState('')
  const [busy, wait] = useState(false)
  const [finishingLogout, finish] = useState(false)
  const [logoutPending, markPending] = useState(false)
  const [pair, review] = useState<Pair | null>(null)
  const token = useRef<string | undefined>(undefined)
  const current = useRef<DurableRepository | null>(null)
  const pending = useRef(false)
  const epoch = useRef(0)
  function enter(next: DurableRepository) {
    current.current?.close()
    current.current = next
    next.onLock = () => {
      if (current.current !== next) return
      current.current = null
      attach(null)
      view('locked')
      say('Planner locked. Pending changes are kept for the same account.')
    }
    attach(next)
    review(null)
    say('')
  }
  function blocked() {
    say('Close other NORTHSTAR tabs to finish the database upgrade.')
  }
  useEffect(() => {
    let live = true
    const bootEpoch = epoch.current
    async function boot() {
      const deviceOnly = devicePreview()
      const result = await landing()
      if (!live || epoch.current !== bootEpoch) return
      callback = undefined
      void cleanupTemporaryDatabases()
      if (!deviceOnly && result) {
        if (result?.type === 'invite' || result?.type === 'recovery') {
          token.current = result.token
          view(result.type)
        } else {
          view('login')
          say('This link is invalid or expired. Request a new link.')
        }
        return
      }
      let marker: string | null = null
      try {
        marker = deviceOnly ? null : localStorage.getItem(key)
        const held = !deviceOnly && localStorage.getItem(logoutKey) === 'yes'
        if (marker === 'locked' || (marker && held)) {
          if (marker !== 'locked') localStorage.setItem(key, 'locked')
          markPending(held)
          if (held) say(unconfirmed)
          view('locked')
          return
        }
        // Only an already open, authorised tab may keep editing a linked planner
        // offline. A cold start never trusts a saved account marker alone.
        if (marker && !navigator.onLine) {
          view('locked')
          say('Reconnect to verify this account. Your unsent changes are still on this device.')
          return
        }
        if (marker) {
          try {
            if ((await principal()) !== marker) throw new AccessDenied()
          } catch (reason) {
            if (reason instanceof AccessDenied && localStorage.getItem(key) === marker) {
              // Keep unsent work, retire the previous offline entitlement and
              // stop other senders. An ordinary network outage is reversible.
              localStorage.setItem(key, 'locked')
              await openDurable(marker, false)
                .then((old) => old.lock())
                .catch(() => undefined)
            }
            throw reason
          }
        }
        const next = await openDurable(marker ?? undefined, false, blocked)
        if (marker && (localStorage.getItem(key) !== marker || localStorage.getItem(logoutKey) === 'yes')) {
          next.close()
          throw new AccessDenied()
        }
        if (!live || epoch.current !== bootEpoch) next.close()
        else enter(next)
      } catch {
        if (live && epoch.current === bootEpoch) {
          view(marker ? 'locked' : 'unavailable')
          say(
            marker
              ? 'Reconnect and sign in to verify access. Your saved account data stays on this device.'
              : 'Storage is unavailable. Keep this profile intact. Allow site storage, close other tabs and retry.',
          )
        }
      }
    }
    void boot()
    // A different owner, a cleared marker and sign-out all retire the
    // previous view. Never overwrite a newer session chosen in a peer tab.
    function retire() {
      epoch.current++
      token.current = undefined
      current.current?.close()
      current.current = null
      attach(null)
      say('Account changed in another tab. Sign in again to open your planner.')
      review((p) => {
        p?.linked.close()
        p?.local.close()
        return null
      })
      view('locked')
    }
    function reconcile() {
      const workspace = current.current?.db.workspace
      if (workspace?.mode !== 'linked') return
      try {
        if (localStorage.getItem(key) === workspace.ownerId && localStorage.getItem(logoutKey) !== 'yes') return
      } catch {
        // Fail closed when returning from a suspended or restricted profile.
      }
      retire()
    }
    const changed = (e: StorageEvent) => {
      if (e.storageArea !== localStorage || devicePreview()) return
      if (e.key === logoutKey) {
        markPending(e.newValue === 'yes')
        if (e.newValue === 'yes') reconcile()
        return
      }
      if (e.key !== key && e.key !== null) return
      if (current.current?.db.workspace.mode === 'local') return
      if (current.current) reconcile()
      else retire()
    }
    // A second email opened in this same tab changes only the fragment.
    // Treat it as a fresh callback, clear old fields and never reuse the first token.
    const replacement = () => {
      if (location.pathname !== '/auth/callback') return
      const result = handleAuthCallback()
      if (!result || devicePreview() || current.current) return
      token.current = undefined
      epoch.current++
      document.querySelector<HTMLFormElement>('main form')?.reset()
      if (pending.current || result.type === 'invalid') {
        view('login')
        say('This link is invalid or expired. Request a new link.')
        return
      }
      token.current = result.token
      say('')
      view(result.type)
    }
    async function reconnect() {
      if (devicePreview() || pending.current) return
      const turn = epoch.current
      try {
        if (localStorage.getItem(logoutKey) !== 'yes') return
        const remote = await logout()
        if (!live || turn !== epoch.current) return
        markPending(false)
        if (!current.current && !token.current) say(logoutMessage(remote))
      } catch {
        if (live && turn === epoch.current && !current.current && !token.current) say(unconfirmed)
      }
    }
    addEventListener('online', reconnect)
    addEventListener('hashchange', replacement)
    addEventListener('storage', changed)
    addEventListener('pageshow', reconcile)
    document.addEventListener('visibilitychange', reconcile, true)
    return () => {
      live = false
      removeEventListener('online', reconnect)
      removeEventListener('hashchange', replacement)
      removeEventListener('storage', changed)
      removeEventListener('pageshow', reconcile)
      document.removeEventListener('visibilitychange', reconcile, true)
      current.current?.close()
    }
  }, [])
  function connect() {
    if (devicePreview()) return
    if (
      document.querySelector('[data-pending-statement]') &&
      !confirm('Discard the unposted statement review to connect?')
    )
      return
    current.current?.close()
    current.current = null
    attach(null)
    view('login')
    say('')
  }
  async function signOut() {
    if (
      !confirm(
        'Lock all tabs? Unsaved drafts will close. Unsent changes stay on this device for your next sign-in.',
      )
    )
      return
    const turn = ++epoch.current
    const active = current.current
    current.current = null
    attach(null)
    view('locked')
    markPending(true)
    let stored = false
    try {
      localStorage.setItem(key, 'locked')
      localStorage.setItem(logoutKey, 'yes')
      stored = true
    } catch {
      /* the database lock is independent */
    }
    finish(true)
    const lock = active?.lock()
    say('Planner locked. Signing out of your account…')
    await lock?.catch(() => undefined)
    try {
      if (!navigator.onLine) throw Error()
      const remote = await logout(stored)
      if (turn !== epoch.current) return
      markPending(false)
      say(logoutMessage(remote))
    } catch {
      if (turn !== epoch.current) return
      say(unconfirmed)
    } finally {
      finish(false)
    }
  }
  async function local() {
    try {
      pair?.linked.close()
      pair?.local.close()
      const turn = epoch.current
      const next = await openDurable(undefined, false, blocked)
      if (turn !== epoch.current) {
        next.close()
        return
      }
      localStorage.removeItem(key)
      token.current = undefined
      enter(next)
    } catch {
      view('unavailable')
      say('Device storage is blocked or full. Close other tabs, allow storage and retry.')
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending.current || finishingLogout) return
    const fields = new FormData(e.currentTarget)
    const email = String(fields.get('email') ?? '').trim()
    const password = String(fields.get('password') ?? '')
    e.currentTarget.reset()
    const turn = epoch.current
    pending.current = true
    wait(true)
    say('')
    let localRepo: DurableRepository | undefined, linked: DurableRepository | undefined
    try {
      if (!navigator.onLine || !trustedTransport()) throw Error()
      if (step === 'forgot') {
        await requestPasswordRecovery(email).catch(() => null)
        if (epoch.current !== turn) return
        say('If eligible, you will receive a recovery link. Check your inbox and wait 15 minutes before trying again.')
        view('login')
        return
      }
      // Returning online in a new tab may have missed the online event.
      // Resolve the previous server session before replacing its cookies.
      if (localStorage.getItem(logoutKey) === 'yes') {
        try {
          await logout()
        } catch {
          if (turn === epoch.current) say(unconfirmed)
          return
        }
        if (turn !== epoch.current) return
        markPending(false)
      }
      if (step === 'invite' || step === 'recovery') {
        if (!token.current) throw Error()
        await confirmPassword(token.current, step, password)
        token.current = undefined
        // Require a fresh credential exchange before admitting any workspace.
        if (epoch.current !== turn) return
        view('login')
        say('Password saved. Sign in with your email and new password.')
        return
      }
      const authenticated = await login(email, password)
      if (epoch.current !== turn || localStorage.getItem(logoutKey) === 'yes') throw Error()
      const id = await principal()
      if (epoch.current !== turn || authenticated.ownerId !== id) throw Error()
      if (localStorage.getItem(logoutKey) === 'yes') throw Error()
      linked = await openDurable(id, true, blocked)
      if (!linked.active || epoch.current !== turn || localStorage.getItem(logoutKey) === 'yes') throw Error()
      if (localStorage.getItem(key) === id || step === 'locked') {
        localStorage.setItem(key, id)
        enter(linked)
        return
      }
      localRepo = await openDurable()
      const status = await syncNow(linked)
      if (epoch.current !== turn) throw Error()
      if (status.state !== 'synced') {
        if (
          linked.active &&
          ['conflict', 'pending', 'offline'].includes(status.state) &&
          (status.pending || status.conflicts)
        ) {
          localRepo.close()
          localStorage.setItem(key, id)
          enter(linked)
          return
        }
        throw Error()
      }
      const comparison = await compareLink(localRepo, linked)
      if (epoch.current !== turn) throw Error()
      review({ local: localRepo, linked, comparison })
      view('compare')
    } catch {
      localRepo?.close()
      linked?.close()
      if (turn !== epoch.current) return
      say(
        step === 'invite' || step === 'recovery'
          ? 'Could not verify access. Check your connection. If the link has expired, request a new one.'
          : 'Could not verify access. Check your connection, email and password.',
      )
    } finally {
      pending.current = false
      wait(false)
    }
  }
  async function choose(copy: boolean) {
    if (!pair || pending.current || !pair.linked.active) return
    if (
      copy &&
      !confirm(
        'Copy this planner to the empty account and queue it for sync? The local original will stay separate.',
      )
    )
      return
    const turn = epoch.current
    pending.current = true
    wait(true)
    try {
      if ((await principal()) !== pair.linked.db.workspace.ownerId || turn !== epoch.current) throw Error()
      if (copy) await importLocal(pair.local, pair.linked, pair.comparison)
      if (!pair.linked.active || turn !== epoch.current) throw Error()
      localStorage.setItem(key, pair.linked.db.workspace.ownerId)
      pair.local.close()
      enter(pair.linked)
    } catch {
      say(
        'The comparison has changed or storage is unavailable. Return to your local planner and compare again.',
      )
    } finally {
      pending.current = false
      wait(false)
    }
  }
  if (repo)
    return (
      <Content personal={repo} actions={{ connect, signOut }}>
        {children}
      </Content>
    )
  const creating = step === 'invite' || step === 'recovery'
  const title = {
    boot: 'Opening planner…',
    locked: 'Unlock your planner',
    login: 'Connect account',
    invite: 'Accept invitation',
    recovery: 'Set a new password',
    compare: 'Choose a planner',
    forgot: 'Recover account',
    unavailable: 'Storage unavailable',
  }[step]
  return (
    <main className="account-entry stack">
      <Wordmark theme={document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'} />
      <h1>{title}</h1>
      {note && <p role="status" className="account-notice">{note}</p>}
      {step === 'compare' && pair ? (
        <div className="stack">
          <dl className="account-totals">
            <div><dt>Records on this device</dt><dd>{pair.comparison.localRows}</dd></div>
            <div><dt>Records in the account</dt><dd>{pair.comparison.linkedRows}</dd></div>
            <div><dt>Matching</dt><dd>{pair.comparison.duplicates}</dd></div>
            <div><dt>Different</dt><dd>{pair.comparison.differences}</dd></div>
            <div><dt>Pending changes</dt><dd>{pair.comparison.pending}</dd></div>
          </dl>
          <p>{pair.comparison.canImport
            ? 'The account has only default records. Copying queues your planner for sync and keeps the device original separate.'
            : 'Your device planner stays separate. Copying requires an empty account with no pending changes.'}
          </p>
          <p className="account-help">
            This browser stores unencrypted records. Keep this tab open to work offline.
            Reopening the account requires a connection.
          </p>
          <button className="btn primary" disabled={busy || finishingLogout} onClick={() => choose(false)}>
            Open account without copying
          </button>
          {pair.comparison.canImport && (
            <button className="btn" disabled={busy || finishingLogout} onClick={() => choose(true)}>
              Copy device planner into account
            </button>
          )}
        </div>
      ) : (
        step !== 'boot' &&
        step !== 'unavailable' && (
          <form className="stack" key={step} onSubmit={submit}>
            <p>
              {creating
                ? 'Choose a password of at least 12 characters for your private planner.'
                : step === 'forgot'
                  ? 'Enter the email address for your planner account.'
                  : 'Only the planner owner can sign in.'}
              <span className="account-help">Use a trusted device. This browser stores records without encryption.</span>
            </p>
            {!creating && (
              <label className="field">
                Email
                <input type="email" required autoComplete="username" name="email" />
              </label>
            )}
            {step !== 'forgot' && (
              <label className="field">
                {creating ? 'New password' : 'Password'}
                <input
                  type="password"
                  name="password"
                  required
                  minLength={creating ? 12 : 1}
                  autoComplete={creating ? 'new-password' : 'current-password'}
                />
              </label>
            )}
            <button className="btn primary" disabled={busy || finishingLogout}>
              {busy
                ? 'Checking…'
                : creating
                  ? 'Save password'
                  : step === 'forgot'
                    ? 'Request recovery link'
                    : 'Sign in'}
            </button>
            <button
              className="btn ghost"
              type="button"
              disabled={busy || finishingLogout}
              onClick={() => {
                token.current = undefined
                view(step === 'login' || step === 'locked' ? 'forgot' : 'login')
                say('')
              }}
            >
              {step === 'login' || step === 'locked' ? 'Forgot password?' : 'Back to sign in'}
            </button>
          </form>
        )
      )}
      {step === 'locked' && logoutPending && !finishingLogout && (
        <button className="btn ghost" disabled={busy || finishingLogout} onClick={signOut}>
          Finish account sign-out
        </button>
      )}
      {step !== 'boot' && (
        <button className="btn" disabled={busy || finishingLogout} onClick={local}>
          {step === 'unavailable' ? 'Retry local storage' : 'Open on-device planner'}
        </button>
      )}
    </main>
  )
}
