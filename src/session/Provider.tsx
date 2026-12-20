'use client'
import {
  createContext,
  useContext,
  useRef,
  useEffect,
  useState,
  useSyncExternalStore,
  useLayoutEffect,
  useCallback,
  type ReactNode,
} from 'react'
import { Check, Undo2, X } from 'lucide-react'
import { identity, type Session } from './model'
import {
  demoStart,
  MemoryRepository,
  createSession,
  type Change,
  type CommitOptions,
  type Receipt,
} from './repository'
import { pulse } from '@/ui/motion'
import { Access, type AccessActions } from './Access'
import type { DurableRepository } from './durable'
import { syncNow, syncStatus, type SyncStatus } from './sync'
import { sheetLifetime } from '@/ui/Sheet'
import Worker from '@/shell/Worker'
import type { DateKey } from '@/types/planner'

export type Theme = 'dark' | 'light'
type Notice = { message: string; undo?: Change }
type Presentation = Pick<Receipt, 'opId' | 'status' | 'feedback'>
type UIOptions = CommitOptions & { onCommitted?: (receipt: Readonly<Presentation>) => void }
type Planner = AccessActions & {
  durable: DurableRepository | null
  sync: SyncStatus | null
  retry: () => void
  s: Session
  commit: (label: string, change: Change, options?: UIOptions) => Promise<boolean>
  notify: (message: string) => void
  selectDate: (date: DateKey) => void
  restart: (demo: boolean) => boolean
  win: Receipt | null
  theme: Theme
  setTheme: (theme: Theme) => void
  haptics: boolean
  setHaptics: (enabled: boolean) => void
}
const Context = createContext<Planner | null>(null)
export function usePlanner() {
  const context = useContext(Context)
  if (!context) throw new Error('No active workspace')
  return context
}
const subscribeEmpty = () => () => {}
const now = () => new Date().toISOString()
function observe(repo: DurableRepository, error: () => void, refresh: () => void) {
  repo.onError = error
  repo.onExternalChange = refresh
  return () => {
    repo.onExternalChange = undefined
    repo.onError = undefined
  }
}
export default function Provider({ children }: { children: ReactNode }) {
  const hydrated = useSyncExternalStore(
    subscribeEmpty,
    () => true,
    () => false,
  )
  return hydrated ? (
    <Access content={Workspace}>{children}</Access>
  ) : (
    <div className="boot">
      <span className="boot-mark" role="img" aria-label="NORTH STAR 27" />
    </div>
  )
}
function fresh(demo: boolean) {
  const start = Date.now()
  return {
    instance: identity(),
    repo: new MemoryRepository(createSession(now(), demo)),
    start,
    offset: demo ? Date.parse(demoStart) - start : 0,
  }
}
function Workspace({
  children,
  personal,
  actions,
}: {
  children: ReactNode
  personal: DurableRepository
  actions: AccessActions
}) {
  const [space, setSpace] = useState(() => ({
    instance: identity(),
    repo: personal as MemoryRepository,
    start: Date.now(),
    offset: 0,
  }))
  const durable = space.repo === personal ? personal : null
  const writing = useRef(false)
  const [sync, status] = useState<SyncStatus | null>(null)
  const running = useRef(false)
  const retryRequested = useRef(false)
  const run = useCallback(
    async (retry = false) => {
      if (!durable?.active) return
      if (running.current) {
        if (retry) retryRequested.current = true
        return
      }
      running.current = true
      try {
        let force = retry
        do {
          retryRequested.current = false
          try {
            const result = await syncNow(durable, force)
            if (durable.active) status(result)
          } catch {
            if (durable.active) status(await syncStatus(durable).catch(() => null))
          }
          force = true
        } while (durable.active && retryRequested.current)
      } finally {
        running.current = false
      }
    },
    [durable],
  )
  const { repo, offset } = space
  const s = useSyncExternalStore(repo.subscribe, repo.getSnapshot, repo.getSnapshot)
  const [notice, setNotice] = useState<Notice | null>(null)
  const receipt = useRef<HTMLElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)
  const dismissNotice = useCallback(() => {
    // Return a keyboard user to their work only when the departing notice has focus.
    if (receipt.current?.contains(document.activeElement)) {
      const prior = returnTo.current
      const target = prior?.isConnected && !prior.matches(':disabled')
        ? prior : document.querySelector<HTMLElement>('main')
      target?.focus({ preventScroll: true })
    }
    returnTo.current = null
    setNotice(null)
  }, [])
  const [win, setWin] = useState<Receipt | null>(null)
  const [theme, setTheme] = useState<Theme>(personal.preferences.theme)
  // Keep the sheet top layer, browser chrome and native inputs in the same tab theme.
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--color-void').trim())
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme)
  }, [theme])
  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (!event.repeat && event.altKey && event.shiftKey && event.code === 'KeyL') {
        event.preventDefault()
        setTheme((old) => (old === 'dark' ? 'light' : 'dark'))
      }
    }
    window.addEventListener('keydown', toggle)
    return () => window.removeEventListener('keydown', toggle)
  }, [])
  const [haptics, setHaptics] = useState(personal.preferences.haptics)
  const notify = useCallback((message: string) => setNotice({ message }), [])
  useEffect(() => {
    if (!durable) return
    if (theme === durable.preferences.theme && haptics === durable.preferences.haptics) return
    void durable
      .savePreferences({ theme, haptics })
      .catch(() => notify('Device preferences could not be saved.'))
  }, [durable, theme, haptics, notify])
  useEffect(() => {
    if (!durable) return
    const refresh = () => {
      void run()
    }
    const stop = observe(
      durable,
      () => notify('Storage could not refresh. Close other tabs and retry.'),
      () => {
        setTheme(durable.preferences.theme)
        setHaptics(durable.preferences.haptics)
        void syncStatus(durable)
          .then(status)
          .catch(() => undefined)
      },
    )
    const wake = (e: MessageEvent) => {
      if (e.data === 'northstar-sync') refresh()
    }
    refresh()
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    document.addEventListener('visibilitychange', refresh)
    navigator.serviceWorker?.addEventListener('message', wake)
    const timer = window.setInterval(refresh, 45000)
    return () => {
      stop()
      clearInterval(timer)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      document.removeEventListener('visibilitychange', refresh)
      navigator.serviceWorker?.removeEventListener('message', wake)
    }
  }, [durable, run, notify])
  useEffect(() => {
    const update = () => repo.tick(new Date(Date.now() + offset).toISOString())
    const id = window.setInterval(update, 1000)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pageshow', update)
    const warn = (event: BeforeUnloadEvent) => {
      if (
        writing.current ||
        (!durable && repo.getSnapshot().revision) ||
        document.querySelector('dialog[open][data-dirty=true], [data-pending-statement]')
      ) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('pageshow', update)
      window.removeEventListener('beforeunload', warn)
    }
  }, [repo, offset, durable])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(dismissNotice, notice.undo ? 10000 : 5200)
    return () => clearTimeout(id)
  }, [notice, dismissNotice])
  useEffect(() => {
    if (!win) return
    const id = window.setTimeout(() => setWin(null), 540)
    return () => clearTimeout(id)
  }, [win])
  const commit = useCallback(
    async (label: string, change: Change, { onCommitted, ...options }: UIOptions = {}) => {
      if (writing.current) {
        notify('Save in progress. Wait for the receipt before trying again.')
        return false
      }
      const life = sheetLifetime()
      if (life) options.signal = options.signal ? AbortSignal.any([life, options.signal]) : life
      if (options.signal?.aborted) return false
      writing.current = true
      try {
        const receipt = durable
          ? await durable.commit(change, options)
          : repo.apply(repo.prepare(change, options))
        if (options.signal?.aborted || (durable && !durable.active)) return false
        if (durable) void run()
        if (receipt.status === 'duplicate') return true
        if (receipt.feedback !== 'neutral') pulse(receipt.feedback, haptics)
        if (receipt.feedback === 'paid') setWin(receipt)
        setNotice({ message: label, undo: options.undo })
        // This observer is outside the writer. It cannot change or invalidate a receipt.
        if (onCommitted && receipt.status === 'committed' && receipt.opId === options.opId) {
          const { opId, status, feedback } = receipt
          try {
            onCommitted({ opId, status, feedback })
          } catch {
            /* Already committed. */
          }
        }
        return true
      } catch (e) {
        if (options.signal?.aborted || (durable && !durable.active)) return false
        if (options.throwOnError) throw e
        notify(e instanceof Error ? e.message : 'Change rejected. Review your inputs.')
        return false
      } finally {
        writing.current = false
      }
    },
    [repo, haptics, notify, durable, run],
  )
  const restart = (demo: boolean) => {
    if (writing.current) return false
    if (
      ((s.demo && s.revision) || document.querySelector('[data-pending-statement]')) &&
      !window.confirm('Discard temporary changes? Saved personal records stay on this device.')
    )
      return false
    setWin(null)
    setNotice(null)
    setTheme(demo ? 'dark' : personal.preferences.theme)
    setHaptics(demo ? false : personal.preferences.haptics)
    setSpace(demo ? fresh(true) : { instance: identity(), repo: personal, start: Date.now(), offset: 0 })
    window.scrollTo(0, 0)
    return true
  }
  return (
    <Context.Provider
      value={{
        ...actions,
        durable,
        sync,
        retry: () => void run(true),
        s,
        commit,
        notify,
        selectDate: repo.selectDate,
        restart,
        win,
        theme,
        setTheme,
        haptics,
        setHaptics,
      }}
    >
      <Worker demo={s.demo} dirty={s.demo && s.revision > 0} />
      <div key={space.instance}>{children}</div>
      <div className="live">
        {notice && (
          <aside
            ref={receipt}
            className="toast"
            role="status"
            aria-atomic="true"
            data-feedback={win ? 'paid' : 'normal'}
            onFocusCapture={({ relatedTarget, currentTarget }) => {
              if (relatedTarget instanceof HTMLElement && !currentTarget.contains(relatedTarget)) {
                returnTo.current = relatedTarget === document.body ? null : relatedTarget
              }
            }}
          >
            <Check size={17} aria-hidden />
            <span>{notice.message}</span>
            {notice.undo && (
              <button className="btn ghost" onClick={() => commit('Undone', notice.undo!)}>
                <Undo2 size={16} />
                Undo
              </button>
            )}
            <button className="icon-btn" aria-label="Dismiss message" onClick={dismissNotice}>
              <X size={16} />
            </button>
          </aside>
        )}
      </div>
    </Context.Provider>
  )
}
