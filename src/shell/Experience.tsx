'use client'
import { usePathname } from 'next/navigation'
import { useState, useCallback, useEffect, useRef, type MouseEvent } from 'react'
import {
  CalendarDays,
  Wallet,
  PanelsTopLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Moon,
  Settings2,
  Sun,
  Target,
  FlaskConical,
  RefreshCcw,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { usePlanner } from '@/session/Provider'
import { Brand, PillarIcon, pillarLabels } from '@/ui/PillarIcon'
import type { Pillar } from '@/types/planner'
import { Sheet } from '@/ui/Sheet'
import Goal from '@/features/goal/Goal'
import Today from '@/features/today/Today'
import { dayNumber } from '@/contract/calendar'
import { ShellStatus } from './Worker'
import { fullDate, localDate, sastTime } from '@/ui/format'
import Board from '@/features/board/Board'
import RecoveryTools from '@/features/recovery/RecoveryTools'
import { devicePreview } from '@/session/deployment'
import { InspectChanges } from '@/session/InspectChanges'
import type { SyncStatus } from '@/session/sync'
import Budget from '@/features/budget/Budget'
import { ImportProvider } from '@/features/budget/statements/Import'
import Plan, { PlanProvider } from '@/features/plan/Plan'
import CommandBar from '@/features/copilot/CommandBar'
import { NodeMark } from '@/features/copilot/node/Artwork'
import { createReceiptGate } from '@/features/copilot/node/controller'
import { RecallProvider, MemoryControls } from '@/features/copilot/Recall'
import { EditSheet } from '@/features/today/Daily'
import { ResultEditor } from '@/features/goal/Results'
import { ReviewForm, span } from '@/features/today/Review'
import { ToolsContext, type Tools, type PilotMode, type BudgetMode, type BudgetTarget } from './Tools'
import { afterLayer, navigate, type Route } from './navigation'
import './shell.css'

function syncLabel(sync: SyncStatus | null) {
  if (!sync) return 'Checking'
  if (sync.state === 'pending') return 'Pending · ' + sync.pending
  if (sync.state === 'conflict') return 'Needs review'
  if (sync.state === 'auth') return 'Sign in to resume'
  if (sync.state === 'offline') return 'Offline · ' + sync.pending
  if (sync.state === 'synced' && sync.lastSync) return 'Synced at ' + sastTime(sync.lastSync)
  return 'On this device'
}
const slots = ['Today', 'Plan', 'Goal', 'Budget', 'Board'] as const
function Preferences({ close }: { close: () => void }) {
  const { s, restart, haptics, setHaptics, theme, setTheme, durable, sync, connect, signOut, retry } =
    usePlanner()
  const linked = durable?.db.workspace.mode === 'linked'
  const canVibrate = typeof navigator.vibrate === 'function'
  return (
    <Sheet title="Settings" onClose={close}>
      <div className="stack settings">
        <div className="setting-summary">
          <p className="session-line">
            <ShieldCheck size={20} aria-hidden />
            {s.demo ? 'Session only · Reloading clears changes' : linked ? syncLabel(sync) : 'On this device'}
          </p>
          <p>
            {s.demo
              ? 'Sample workspace · Synthetic entries'
              : linked
                ? 'Private account · Saved locally first'
                : 'Saved in this browser. Export a backup before clearing site data or changing devices.'}
          </p>
          {durable && (
            <div className="stack">
              {linked ? (
                <>
                  <p className="sync-counts mono">
                    <span>Pending · {sync?.pending ?? '…'}</span>
                    <span>Conflicts · {sync?.conflicts ?? '…'}</span>
                  </p>
                  {!!sync?.groups.length && (
                    <details>
                      <summary>Inspect changes</summary>
                      <ul>
                        {sync.groups.map((group, i) => (
                          <li key={i}>{group}</li>
                        ))}
                      </ul>
                      <InspectChanges repo={durable} />
                    </details>
                  )}
                  {sync?.state === 'conflict' && (
                    <p>
                      Conflicting records are held for review. Export a backup and compare the last confirmed
                      records before resolving differences.
                    </p>
                  )}
                  <button className="btn" onClick={retry}>
                    Retry now
                  </button>
                  <p className="muted">Signing out locks every tab. Unsent changes stay on this device.</p>
                  <button className="btn" onClick={signOut}>
                    Sign out and lock
                  </button>
                </>
              ) : (
                devicePreview() ? <p>Private preview · Use test data only. Cloud access is off.</p> : <button className="btn settings-route" onClick={connect}>
                  <UserRound size={20} aria-hidden />
                  Connect account
                  <ChevronRight size={18} aria-hidden />
                </button>
              )}
            </div>
          )}
        </div>
        <RecoveryTools />
        <section className="setting-group stack">
          <h3>Appearance</h3>
          <div className="theme-switch" role="group" aria-label="Appearance" aria-keyshortcuts="Alt+Shift+L">
            <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>
              <Moon size={18} aria-hidden />
              Dark
            </button>
            <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>
              <Sun size={18} aria-hidden />
              Light
            </button>
          </div>
          <small className="muted">Alt + Shift + L switches theme in any view.</small>
        </section>
        <section className="setting-group stack">
          <h3>Feedback</h3>
          <label className="row">
            <input
              type="checkbox"
              disabled={!canVibrate}
              checked={haptics}
              onChange={(e) => setHaptics(e.target.checked)}
            />
            Haptic feedback
          </label>
          <p className="muted">
            {canVibrate
              ? 'Optional vibration after a check or paid increase.'
              : 'This browser does not support vibration.'}{' '}
            Motion follows your device preferences.
          </p>
        </section>
        <div className="setting-group stack">
          <h3>Time and currency</h3>
          <p>Africa/Johannesburg · ZAR</p>
          <p className="muted">
            {fullDate(localDate(s.now))} · {sastTime(s.now)} SAST
          </p>
          <details className="pillar-key">
            <summary>Calendar symbols</summary>
            <ul>
              {(Object.keys(pillarLabels) as Pillar[]).map((pillar) => (
                <li key={pillar}>
                  <PillarIcon pillar={pillar} size={16} />
                  <PillarIcon pillar={pillar} size={24} />
                  <PillarIcon pillar={pillar} size={pillar === 'dayJob' ? 96 : 48} />
                  <span>{pillarLabels[pillar]}</span>
                </li>
              ))}
            </ul>
          </details>
        </div>
        <div className="setting-group stack">
          <h3>Co-Pilot memory</h3>
          <MemoryControls />
        </div>
        <div className="setting-group stack">
          <h3>Offline app</h3>
          <ShellStatus />
        </div>
        <div className="setting-group stack">
          <h3>Workspace</h3>
          <p className="muted">
            {s.demo
              ? 'Restarting or leaving clears sample edits. Leaving opens your saved planner.'
              : 'The sample opens separately. Reloading clears sample changes.'}
          </p>
          <button
            className="btn"
            onClick={() => {
              if (restart(true)) close()
            }}
          >
            <FlaskConical size={18} />
            {s.demo ? 'Restart sample day' : 'Try sample day'}
          </button>
          {s.demo && (
            <button
              className="btn danger"
              onClick={() => {
                if (
                  (s.revision ||
                    document.querySelector('[data-pending-statement]') ||
                    window.confirm('Leave the temporary sample and return to your saved planner?')) &&
                  restart(false)
                )
                  close()
              }}
            >
              <RefreshCcw size={18} />
              Leave sample and reset
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}
function scopeFor(path: string): PilotMode {
  return path === '/goal'
    ? 'goal'
    : path === '/budget'
      ? 'budget'
      : path.startsWith('/plan') || path === '/board'
        ? 'month'
        : 'daily'
}
export default function Experience() {
  const path = usePathname()
  const { s, selectDate, restart, durable, sync, connect } = usePlanner()
  const linked = durable?.db.workspace.mode === 'linked'
  const status = s.demo ? 'Sample' : linked ? syncLabel(sync) : 'Device'
  const [compact, collapse] = useState(false)
  const [settings, open] = useState(false)
  const [acknowledged, ack] = useState(() => {
    try {
      return localStorage.getItem('ns27:choice') === 'local'
    } catch {
      return false
    }
  })
  const [budgetTarget, setTarget] = useState<BudgetTarget | null>(null)
  const [budgetMode, setBudgetMode] = useState<BudgetMode>('weekly')
  const [modal, show] = useState<PilotMode | 'capture' | 'result' | 'week' | 'monthReview' | null>(null)
  const [planPath, rememberPath] = useState<Route>(path === '/plan/year' ? '/plan/year' : '/plan')
  const inPlan = path.startsWith('/plan')
  const current = scopeFor(path)
  // Workspace keys this subtree to one in-memory owner, including across routes.
  const [gate] = useState(createReceiptGate)
  const [introduced, setIntroduced] = useState(false)
  const pilotOpen = modal !== null && !['capture', 'result', 'week', 'monthReview'].includes(modal)
  const close = () => {
    if (pilotOpen) setIntroduced(true)
    show(null)
  }
  const clearBudgetTarget = useCallback(() => setTarget(null), [])
  const tools: Tools = {
    openPilot: (mode) => afterLayer(() => show(mode)),
    budgetTarget,
    clearBudgetTarget,
    budgetMode,
    setBudgetMode,
    openBudget: (target) =>
      afterLayer(() => {
        setTarget(target ?? null)
        navigate('/budget')
      }),
    openCapture: () => afterLayer(() => show('capture')),
    openResult: () => afterLayer(() => show('result')),
    openReview: (period) => afterLayer(() => show(period === 'week' ? 'week' : 'monthReview')),
  }
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (!document.querySelector('dialog[open]')) show(scopeFor(window.location.pathname))
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const last = useRef(path)
  const positions = useRef<Record<string, number>>({})
  useEffect(() => {
    if (path === '/plan/year' || path === '/plan/month' || path === '/plan')
      queueMicrotask(() => rememberPath(path))
    if (last.current !== path) {
      window.scrollTo(0, positions.current[path] ?? 0)
      document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true })
      last.current = path
    }
    const save = () => {
      positions.current[path] = scrollY
    }
    window.addEventListener('scroll', save)
    return () => window.removeEventListener('scroll', save)
  }, [path])
  const click = (e: MouseEvent, href: Route) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
    e.preventDefault()
    if (window.location.pathname === href) {
      if (href === '/') selectDate(s.today)
      window.scrollTo(0, 0)
    } else navigate(href)
  }
  const todayNumber = dayNumber(s.date) + 1
  const handleSettings = (
    <button type="button" className="nav-settings" onClick={() => open(true)} aria-label="Settings">
      <Settings2 size={21} />
      <span>Settings</span>
    </button>
  )
  return (
    <ToolsContext.Provider value={tools}>
      <RecallProvider>
        <PlanProvider>
          <ImportProvider>
            <div className="application" data-collapsed={compact}>
              <header className="phone-top">
                <Brand />
                <span className="status-dot">{status}</span>
                <time className="shell-time">{sastTime(s.now)} SAST</time>
                {handleSettings}
              </header>
              <aside className="rail">
                <Brand />
                <div className="rail-mode">
                  <span className="status-dot">{status}</span>
                  <button
                    type="button"
                    className="icon-btn"
                    title={compact ? 'Expand navigation' : 'Collapse navigation'}
                    aria-expanded={!compact}
                    aria-label={compact ? 'Expand navigation' : 'Collapse navigation'}
                    onClick={() => collapse((value) => !value)}
                  >
                    {compact ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
                  </button>
                </div>
                <nav aria-label="Planner">
                  {slots.map((label) => {
                    const href =
                      label === 'Today'
                        ? '/'
                        : label === 'Plan'
                          ? planPath
                          : label === 'Goal'
                            ? '/goal'
                            : label === 'Board'
                              ? '/board'
                              : '/budget'
                    const Icon =
                      label === 'Today'
                        ? Sun
                        : label === 'Plan'
                          ? CalendarDays
                          : label === 'Goal'
                            ? Target
                            : label === 'Board'
                              ? PanelsTopLeft
                              : Wallet
                    return (
                      <a
                        key={label}
                        href={href}
                        className="nav-key"
                        aria-current={(label === 'Plan' ? inPlan : path === href) ? 'page' : undefined}
                        onClick={(e) => click(e, href)}
                      >
                        <Icon size={22} aria-hidden />
                        <span>{label}</span>
                      </a>
                    )
                  })}
                </nav>
                <button
                  className="pilot-trigger"
                  aria-label="Co-Pilot"
                  aria-keyshortcuts="Control+k Meta+k"
                  onClick={() => show(current)}
                >
                  <NodeMark hidden={pilotOpen} />
                  <b>Co-Pilot</b>
                  <span>
                    {inPlan || path === '/board'
                      ? 'Month planner'
                      : path === '/goal'
                        ? 'Goal gaps'
                        : path === '/budget'
                          ? 'Ask about spending'
                          : 'Daily brief'}
                  </span>
                  <ChevronRight className="pilot-chevron" size={18} aria-hidden />
                  <kbd aria-hidden="true">Ctrl K</kbd>
                </button>
                {handleSettings}
                <div className="rail-foot">
                  <div className="rail-day">
                    <div className="between">
                      <b>2027</b>
                      <time className="shell-time">{sastTime(s.now)} SAST</time>
                    </div>
                    <span className="mono">Day {todayNumber} / 365</span>
                    <progress value={todayNumber} max="365" aria-label="Selected day of 2027" />
                  </div>
                  <div className="status-row">
                    <ShieldCheck size={19} />
                    {s.demo ? 'Sample session' : linked ? syncLabel(sync) : 'On this device'}
                  </div>
                </div>
              </aside>
              <main tabIndex={-1}>
                {!s.demo && !linked && !acknowledged && (
                  <aside className="session-banner panel" aria-label="Session controls">
                    <button
                      aria-labelledby="device-label"
                      aria-describedby="device-lifetime"
                      onClick={() => {
                        ack(true)
                        try {
                          localStorage.setItem('ns27:choice', 'local')
                        } catch {
                          /* Already saved in IndexedDB */
                        }
                      }}
                    >
                      <ShieldCheck size={20} aria-hidden />
                      <span>
                        <strong id="device-label">Use on this device</strong>
                        <small id="device-lifetime">Save in this browser across visits.</small>
                      </span>
                      <ChevronRight size={18} aria-hidden />
                    </button>
                    {devicePreview() ? (
                      <p>Private preview · Test data only</p>
                    ) : (
                      <button onClick={connect} aria-labelledby="account-label" aria-describedby="account-path">
                        <UserRound size={20} aria-hidden />
                        <span>
                          <strong id="account-label">Connect account</strong>
                          <small id="account-path">Sign in to compare planners.</small>
                        </span>
                        <ChevronRight size={18} aria-hidden />
                      </button>
                    )}
                    <button onClick={() => restart(true)} aria-labelledby="sample-label" aria-describedby="sample-lifetime">
                      <FlaskConical size={20} aria-hidden />
                      <span>
                        <strong id="sample-label">Try sample day</strong>
                        <small id="sample-lifetime">Session only · Reloading clears changes</small>
                      </span>
                      <ChevronRight size={18} aria-hidden />
                    </button>
                  </aside>
                )}
                <div className="route" key={path}>
                  {path === '/board' ? (
                    <Board />
                  ) : path === '/goal' ? (
                    <Goal />
                  ) : path === '/budget' ? (
                    <Budget />
                  ) : inPlan ? (
                    <Plan mode={path === '/plan/year' ? 'year' : 'month'} />
                  ) : (
                    <Today />
                  )}
                </div>
              </main>
              {settings && <Preferences close={() => open(false)} />}
              {modal === 'capture' ? (
                <EditSheet close={close} />
              ) : modal === 'result' ? (
                <ResultEditor onClose={close} />
              ) : modal === 'week' || modal === 'monthReview' ? (
                <ReviewForm
                  p={span(s.date, modal === 'week' ? 'week' : 'month')}
                  date={s.date}
                  close={close}
                />
              ) : modal ? (
                <CommandBar mode={modal} gate={gate} introduce={!introduced} onClose={close} />
              ) : null}
            </div>
          </ImportProvider>
        </PlanProvider>
      </RecallProvider>
    </ToolsContext.Provider>
  )
}
