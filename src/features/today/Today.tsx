'use client'
import { useCallback, useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  AudioLines,
} from 'lucide-react'
import { dayNumber, mondayWeekday, plannerDate } from '@/contract/calendar'
import { replayGoal } from '@/contract/goal'
import { usePlanner } from '@/session/Provider'
import { weekly } from './weekly'
import { markers, summary } from '../budget/selectors'
import { QuickExpense } from '../budget/Budget'
import { useTools } from '@/shell/Tools'
import { fullDate, localDate, sastTime, money, clock, prettyDate } from '@/ui/format'
import { PillarIcon } from '@/ui/PillarIcon'
import { Rack } from '@/ui/Rack'
import { Sheet } from '@/ui/Sheet'
import type { DateKey } from '@/types/planner'
import { navigate } from '@/shell/navigation'
import { useLaunchShortcut } from '@/shell/Worker'
import { dayEntries, fields, outstanding, suggestTime, activeProtection, momentumSummary } from './calendar'
import { Actions, AddAction, Commitments, Outstanding, Focus, Momentum } from './Daily'
import Review from './Review'
import { ResultButton } from '../goal/Results'
import Editor from './Editor'
import { visibleOrder, defaultOrder, type SectionId } from './layout'
import './today.css'

function HeroAmount({ cents }: { cents: number | null }) {
  const amount = cents === null ? '—' : money(cents)
  return <strong className="score-figure" data-wide={amount.length > 6} data-long={amount.length > 7}>{amount}</strong>
}
function Score() {
  const { s } = usePlanner()
  const snap = replayGoal(s.data.goalResults, s.ownerId, s.today)
  const annual = s.data.monthlyTargets[11]
  return (
    <button
      className="panel revenue"
      onClick={() => navigate('/goal')}
      aria-label={'View Goal · ' + money(snap.mrrCents) + ' of ' + money(annual.mrrCents) + ' MRR · ' + snap.activeClients + ' of ' + annual.clients + ' active clients'}
    >
      <span className="score-title">
        <PillarIcon pillar="lais" size={20} />
        <span className="long-title">LAIS / Paid monthly recurring revenue</span>
        <span className="short-title">Paid MRR</span>
        <ArrowUpRight size={18} aria-hidden />
      </span>
      <HeroAmount cents={snap.mrrCents} />
      <span className="score-detail">of {money(annual.mrrCents)}</span>
      <Rack snapshot={snap} target={annual} />
      <span className="client-row">
        <b>{snap.activeClients} / {annual.clients}</b> <span>active </span>clients
      </span>
      {snap.mrrCents > annual.mrrCents && (
        <span className="overdrive">Overdrive +{money(snap.mrrCents - annual.mrrCents)}</span>
      )}
      {s.date !== s.today && <span className="score-detail">Actuals to {prettyDate(s.today)}</span>}
    </button>
  )
}

function balanceText(left: number) {
  return left < 0 ? 'Over by ' + money(-left) : money(left) + ' left'
}
function Funds() {
  const { s } = usePlanner()
  const funds = weekly(s)
  const { openBudget } = useTools()
  const over = !!funds && funds.left < 0
  const ratio = funds && funds.planned > 0 && !over ? funds.left / funds.planned : null
  const dates = funds && (funds.start === funds.end ? prettyDate(funds.end) :
    funds.start.slice(-2) + '–' + prettyDate(funds.end).padStart(6, '0'))
  return (
    <button
      className="panel funds"
      data-over={over}
      aria-label={funds ? 'Open weekly budget · ' + dates + ' · ' + balanceText(funds.left) + ' · ' + money(funds.spent) + ' spent of ' + money(funds.planned) : 'Set up weekly budget'}
      onClick={() => openBudget({ kind: 'weekly' })}
    >
      <span className="score-title">
        <PillarIcon pillar="budget" size={20} /> {over ? 'Over by' : 'Week left'}
        <ArrowUpRight size={18} aria-hidden />
      </span>
      <HeroAmount cents={funds ? Math.abs(funds.left) : null} />
      <span className="score-detail">{dates ?? 'No budget set'}</span>
      {ratio !== null && (
        <span className="week-meter" aria-hidden>
          <span style={{width: Math.min(1,ratio) * 100 + '%'}} />
        </span>
      )}
      {funds ? (
        <span className="week-numbers">
          {ratio !== null ? (
            <>
              <b>{Math.round(ratio * 100)}%<span className="plan-explanation"> left</span></b>
              <span><span className="plan-explanation">{money(funds.spent)} spent </span>of {money(funds.planned)}</span>
            </>
          ) : <>{money(funds.spent)} spent of {money(funds.planned)}</>}
        </span>
      ) : <span className="set-budget">Set up budget <ChevronRight size={16} aria-hidden /></span>}
    </button>
  )
}
function weekOf(day: DateKey) {
  const start = dayNumber(day) - mondayWeekday(day) + 1
  return Array.from({ length: 7 }, (_, i) =>
    start + i < 0 || start + i >= 365 ? null : plannerDate(start + i),
  )
}
function Week() {
  const { s, selectDate } = usePlanner()
  const index = dayNumber(s.date)
  const days = weekOf(s.date)
  return (
    <section className="panel date-strip">
      <div className="between">
        <h2>
          {weekOf(s.today).includes(s.date) ? 'This week' : 'Week of ' + prettyDate(days.find((d) => !!d)!)}
        </h2>
        <div className="row">
          <button
            className="icon-btn"
            aria-label="Previous week"
            disabled={days.includes('2027-01-01')}
            onClick={() => selectDate(plannerDate(Math.max(0, index - 7)))}
          >
            <ChevronLeft size={19} />
          </button>
          <button
            className="icon-btn"
            aria-label="Next week"
            disabled={days.includes('2027-12-31')}
            onClick={() => selectDate(plannerDate(Math.min(364, index + 7)))}
          >
            <ChevronRight size={19} />
          </button>
        </div>
      </div>
      <div className="days">
        {days.map((day, i) =>
          day ? (
            <button
              key={day}
              data-date={day}
              aria-pressed={s.date === day}
              aria-label={fullDate(day)}
              onClick={() => selectDate(day)}
            >
              <span>{'MTWTFSS'[i]}</span>
              <b>{Number(day.slice(-2))}</b>
              <i className={dayEntries(s, day).length ? 'booked' : ''} />
            </button>
          ) : (
            <span key={i} />
          ),
        )}
      </div>
      <div className="between week-foot">
        <input
          type="date"
          aria-label="Choose a 2027 date"
          min="2027-01-01"
          max="2027-12-31"
          value={s.date}
          onChange={(e) => {
            if (e.target.validity.valid && e.target.value.startsWith('2027-'))
              selectDate(e.target.value as DateKey)
          }}
        />
        {s.today !== s.date && (
          <button className="btn ghost" onClick={() => selectDate(s.today)}>
            Reset date
          </button>
        )}
      </div>
    </section>
  )
}
function Brief() {
  const { s } = usePlanner()
  const entries = dayEntries(s)
  const todo = entries.filter((o) => o.status === 'open')
  const tasks = entries.filter(o => ['task', 'routine'].includes(fields(s,o).kind))
  const next = todo.find((o) => fields(s, o).action)
  const slot = suggestTime(s)
  const [show, setShow] = useState(false)
  const { openPilot } = useTools()
  const { cash, outstanding: bills, forecast } = summary(s)
  const headline = next
    ? fields(s, next).title
    : activeProtection(s)
      ? 'Family & Recovery'
      : slot !== null
        ? 'Open at ' + clock(slot)
        : 'No outstanding action for this day'
  return (
    <section className="panel brief">
      <button onClick={() => setShow(true)} className="stack">
        <span className="between">
          <span className="row">
            <AudioLines size={19} />
            Daily brief
          </span>
          <ArrowUpRight size={18} />
        </span>
        <span className="between">{headline}{next?.timing.kind === 'timed' && <span className="mono">{clock(next.timing.startMinute)}</span>}</span>
        {!!tasks.length && <span className="brief-count">
          {tasks.filter(o => o.status === 'completed').length} of {tasks.length} tasks complete
        </span>}
      </button>
      {show && (
        <Sheet title="Daily brief" onClose={() => setShow(false)}>
          <div className="stack">
            <p className="mono">{fullDate(s.date)}</p>
            {!next && <h3>{headline}</h3>}
            {activeProtection(s) && <p>Keep space for family and recovery.</p>}
            {todo.map((o) => (
              <div key={o.id} className="between brief-line" data-next={next?.id === o.id}>
                <PillarIcon pillar={fields(s,o).pillar} standalone size={20} />
                <span className="brief-item">
                  {next?.id === o.id ? <strong>{fields(s,o).title}</strong> : fields(s, o).title}
                  {next?.id === o.id && fields(s, o).notes && <span className="muted">{fields(s,o).notes}</span>}
                </span>
                <span className="mono">
                  {o.timing.kind === 'timed' ? clock(o.timing.startMinute) : 'All day'}
                </span>
              </div>
            ))}
            <p>
              Household cash · {cash === null ? 'Opening balance missing' : money(cash)} · {bills.length}{' '}
              unpaid {bills.length === 1 ? 'bill' : 'bills'}
            </p>
            {forecast.firstShortfall && (
              <p className="error">Projected shortfall · {money(forecast.firstShortfall.amountCents)}</p>
            )}
            <button
              className="btn"
              onClick={() => {
                setShow(false)
                openPilot('daily')
              }}
            >
              Open Co-Pilot
            </button>
            <p className="muted">
              {outstanding(s).length} earlier {outstanding(s).length === 1 ? 'task' : 'tasks'} still open.
            </p>
          </div>
        </Sheet>
      )}
    </section>
  )
}

function Household() {
  const { s, selectDate } = usePlanner()
  const { openBudget } = useTools()
  const { cash, outstanding: bills, forecast } = summary(s)
  const upcoming = markers(s).filter(
    (r) => !r.settled && r.date >= s.date && dayNumber(r.date) - dayNumber(s.date) <= 7,
  )
  const due = forecast.firstShortfall
  return (
    <section className="panel stack rv" aria-label="Household">
      <div className="between">
        <h2>Household</h2>
        <PillarIcon pillar="budget" size={24} />
      </div>
      <button className="rv-link" onClick={() => openBudget({ kind: 'cash' })}>
        <span>
          {cash === null ? 'Set opening cash' : 'Cash · ' + money(cash)}
          <small>
            {cash === null ? 'Balance unknown · ' : ''}
            {bills.length} unpaid {bills.length === 1 ? 'bill' : 'bills'} · {new Date(s.date + 'T12:00:00Z').toLocaleDateString('en-GB', {month: 'short', year: 'numeric', timeZone: 'Africa/Johannesburg'})}
          </small>
        </span>
        <ChevronRight size={18} />
      </button>
      {due && (
        <p role="status" className="error">
          Forecast shortfall · {money(due.amountCents)} ·{' '}
          {due.date === 'opening' ? 'opening balance' : prettyDate(due.date)}
        </p>
      )}
      {upcoming.slice(0, 3).map((r) => (
        <button
          className="rv-link"
          key={r.id}
          onClick={() => {
            selectDate(r.date)
            openBudget({ kind: r.kind, id: r.id })
          }}
        >
          <span>
            {r.label}
            <small>
              {r.kind === 'bill' ? 'Due' : 'Expected'} {prettyDate(r.date)} ·{' '}
              {r.amountCents === null ? 'Amount unknown' : money(r.amountCents)}
            </small>
          </span>
          <ChevronRight size={18} />
        </button>
      ))}
      {!upcoming.length && <p>No unsettled dates in the next seven days.</p>}
      {upcoming.length > 3 && (
        <button className="btn" onClick={() => openBudget({ kind: 'monthly' })}>
          See all commitments
        </button>
      )}
    </section>
  )
}

export default function Today() {
  const { s, notify, selectDate } = usePlanner()
  const launch = useCallback(
    (action: 'capture' | 'mrr' | 'expense') => {
      const button = document.querySelector<HTMLButtonElement>(
        action === 'capture' ? '[data-capture]' : action === 'expense' ? '[data-quick-expense]' : '[data-log-result]',
      )
      if (button) button.click()
      else notify('Capture is unavailable during 2027 review.')
    },
    [notify],
  )
  useLaunchShortcut(launch)
  const active = s.phase === 'active'
  const isToday = s.date === s.today
  const missed = outstanding(s).length
  const current = dayEntries(s)
  const goal = replayGoal(s.data.goalResults, s.ownerId, s.today)
  const cash = weekly(s)
  const momentum = momentumSummary(s)
  const visible = defaultOrder.filter((id) => id !== 'vision' && (id !== 'outstanding' || !!missed))
  const order = visibleOrder(s.layouts[s.date], visible)
  const cards: Partial<Record<SectionId, ReactNode>> = {
    score: <Score />,
    funds: <Funds />,
    quick: (
      <div className="quick">
        <AddAction />
        <ResultButton />
        <QuickExpense className="btn" />
      </div>
    ),
    actions: <Actions />,
    commitments: <Commitments />,
    outstanding: <Outstanding />,
    focus: <Focus />,
    week: <Week />,
    household: <Household />,
    brief: <Brief />,
    review: <Review />,
    momentum: <Momentum />,
  }
  const title =
    s.phase === 'preview'
      ? 'Planning 2027'
      : s.phase === 'review'
        ? '2027 review'
        : isToday
          ? 'Today'
          : prettyDate(s.date)
  return (
    <div className="today">
      <header className="today-heading">
        <div className="between">
          <h1>{title}</h1>
          <Editor
            visible={visible}
            summaries={{
              score: money(goal.mrrCents) + ' · ' + goal.activeClients + ' clients',
              funds: cash ? balanceText(cash.left) : 'No budget set',
              actions: current.filter((o) => fields(s, o).action).length + ' scheduled',
              outstanding: missed + ' still open',
              momentum: momentum.percent === null ? 'No committed days yet' : momentum.percent + '%',
            }}
          />
        </div>
        <div className="day-subtitle">
          {fullDate(active ? s.date : localDate(s.now))}
          {(!active || isToday) && <span> · {sastTime(s.now)} SAST</span>}
        </div>
        {(!isToday || !active || activeProtection(s)) && (
          <div className="day-flags">
            {!active && (
              <span>
                <CalendarDays size={15} />
                {s.phase === 'preview' ? 'Planning preview' : 'Reviewing'} · {fullDate(s.date)}
              </span>
            )}
            {activeProtection(s) && (
              <span>{s.date >= '2027-12-15' ? 'Hold & Protect · ' : ''}Family & Recovery</span>
            )}
            {!isToday && (
              <button onClick={() => selectDate(s.today)}>{active ? 'Back to today' : 'Reset date'}</button>
            )}
          </div>
        )}
      </header>
      <div className="today-grid">
        {order.map((id, i) => (
          <div
            data-section={id}
            key={id}
            className={
              (i === 0 && id === 'score' && order[1] === 'funds') ||
              (i === 1 && id === 'funds' && order[0] === 'score')
                ? 'paired'
                : ''
            }
          >
            {cards[id]}
          </div>
        ))}
      </div>
    </div>
  )
}
