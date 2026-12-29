'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { SearchInput } from '@/components/ui/SearchInput'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyBox, Panel, SideDrawer, StatusPill, SummaryTile, TONES } from '@/components/field/FieldParts'
import {
  IconCalendar,
  IconCalendarCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconHourglass,
  IconOkCircle,
  IconRefresh,
  IconSun,
  IconUsers,
  IconWarn,
  IconXCircle,
} from '@/components/ui/icons'
import { ROLE_LABELS } from '@/lib/roles'
import { PROBLEM_TEXT, STATE_TEXT, bucketOf, hoursBetween, istMonth, istTime, istToday, monthGrid, monthTally, shiftMonth, stateTone } from '@/lib/attendance'

/**
 * Attendance for the admin, copied from the HRMS (spec docs/superpowers/specs/2026-12-29-hrms-attendance-design.md):
 * one day across technicians, area heads, sales executives and team leaders; a person's month in the drawer.
 * View only — punches, leave and offs are made in the HRMS. People are matched by employee ID, so a missing or wrong
 * ID has its own card.
 */
const ROLE_FILTERS = [
  { key: '', label: 'Everyone' },
  { key: 'TECHNICIAN', label: 'Technicians' },
  { key: 'AREA_HEAD', label: 'Area heads' },
  { key: 'SALES_EXECUTIVE', label: 'Sales executives' },
  { key: 'TEAM_LEADER', label: 'Team leaders' },
]
const CARDS = [
  { key: 'working', label: 'Working now', icon: IconClock, tone: 'info' },
  { key: 'present', label: 'Present', icon: IconOkCircle, tone: 'ok' },
  { key: 'late', label: 'Late / half day', icon: IconHourglass, tone: 'warn' },
  { key: 'absent', label: 'Absent', icon: IconXCircle, tone: 'bad' },
  { key: 'leave', label: 'Leave', icon: IconCalendarCheck, tone: 'muted' },
  { key: 'notStarted', label: 'Not in yet', icon: IconCalendar, tone: 'muted' },
  { key: 'off', label: 'Off', icon: IconSun, tone: 'muted' },
  { key: 'fix', label: 'ID to fix', icon: IconWarn, tone: 'warn' },
]
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthTitle = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`
const longDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const shiftDay = (d, by) => {
  const x = new Date(`${d}T00:00:00Z`)
  x.setUTCDate(x.getUTCDate() + by)
  return x.toISOString().slice(0, 10)
}
const initials = (name) =>
  (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

function StatePill({ day }) {
  if (!STATE_TEXT[day.state]) return <span className="text-faint">—</span>
  return <StatusPill tone={stateTone(day.state)}>{STATE_TEXT[day.state]}</StatusPill>
}

function Person({ user }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fiber-tint text-xs font-bold text-fiber">{initials(user.name)}</span>
      <div className="min-w-0">
        <p className="truncate font-bold">{user.name}</p>
        <p className="text-xs text-muted">{ROLE_LABELS[user.role] ?? user.role}</p>
      </div>
    </div>
  )
}

/** The ID and the HRMS's own name for it: an ID typed on the wrong login shows here. */
function HrmsId({ user }) {
  if (!user.employeeId) return <span className="text-faint">—</span>
  return (
    <div className="min-w-0">
      <p className="text-sm font-medium tabular-nums">{user.employeeId}</p>
      {user.hrmsName ? <p className="truncate text-xs text-muted">{user.hrmsName}</p> : null}
    </div>
  )
}

const Clock = ({ at }) => (at ? <span className="font-bold tabular-nums">{istTime(at)}</span> : <span className="text-faint">—</span>)

/* ── A person's month, in the drawer ─────────────────────────────────────── */
function PersonDrawer({ person, onClose }) {
  const [month, setMonth] = useState(istMonth())
  const [data, setData] = useState(null)
  const [picked, setPicked] = useState(null)
  const [error, setError] = useState(null)
  const load = useCallback(() => {
    apiClient
      .get('/attendance/calendar', { params: { userId: person.id, month } })
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load the month')))
  }, [person.id, month])
  useEffect(load, [load])

  const days = data?.month === month ? data.days : null
  const byDay = new Map((days ?? []).map((d) => [d.date, d]))
  const day = picked ? byDay.get(picked) : null
  const today = istToday()
  const tally = monthTally(days)

  return (
    <SideDrawer open onClose={onClose} title={person.name} subtitle={[ROLE_LABELS[person.role] ?? person.role, person.employeeId ? `ID ${person.employeeId}` : null].filter(Boolean).join(' · ')}>
      {error ? <p className="rounded-btn bg-bad-tint px-4 py-2 text-sm text-bad">{error}</p> : null}
      {data?.problem ? <p className="rounded-btn bg-warn-tint px-4 py-2 text-sm text-warn">{STATE_TEXT[data.problem]}. {PROBLEM_TEXT[data.problem]}</p> : null}
      {days && !data.problem && !data.copied ? <p className="rounded-btn bg-line/50 px-4 py-2 text-sm text-muted">We copy this month and the one before it. Older months are in the HRMS.</p> : null}
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="btn btn-ghost btn-sm btn-square" aria-label="Previous month">
          <IconChevronLeft className="h-4 w-4" />
        </button>
        <p className="font-bold">{monthTitle(month)}</p>
        <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= istMonth()} className="btn btn-ghost btn-sm btn-square" aria-label="Next month">
          <IconChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Present', tally.present, 'ok'],
          ['Half day', tally.halfDay, 'warn'],
          ['Absent', tally.absent, 'bad'],
          ['Leave', tally.leave, 'muted'],
        ].map(([label, n, tone]) => (
          <div key={label} className="rounded-card bg-card p-3 text-center shadow-soft">
            <p className={`text-2xl font-bold tabular-nums ${TONES[tone].tint.split(' ')[1]}`}>{days ? n : '—'}</p>
            <p className="text-xs text-muted">{label}</p>
          </div>
        ))}
      </div>

      <Panel>
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>
        {monthGrid(month).map((week, i) => (
          <div key={i} className="mt-1 grid grid-cols-7 gap-1">
            {week.map((d, j) => {
              if (!d) return <div key={j} />
              const v = byDay.get(d)
              const filled = v && STATE_TEXT[v.state] && v.state !== 'NOT_STARTED'
              return (
                <button
                  key={j}
                  type="button"
                  onClick={() => setPicked(d)}
                  title={v ? STATE_TEXT[v.state] : ''}
                  className={`relative flex h-11 flex-col items-center justify-center rounded-btn text-sm tabular-nums transition-colors ${filled ? TONES[stateTone(v.state)].tint : 'hover:bg-line/40'} ${
                    picked === d ? 'ring-2 ring-fiber' : d === today ? 'ring-1 ring-ink/40' : ''
                  }`}
                >
                  {Number(d.slice(8))}
                </button>
              )
            })}
          </div>
        ))}
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted">
          {[
            ['ok', 'Present'],
            ['warn', 'Late, left early, half day, no punch out, or asked for'],
            ['bad', 'Absent'],
            ['muted', 'Leave or off'],
          ].map(([tone, label]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-sm ${TONES[tone].dot}`} />
              {label}
            </span>
          ))}
        </div>
      </Panel>

      {day ? (
        <Panel title={longDay(day.date)} action={<StatePill day={day} />}>
          {day.holidayName ? <p className="mb-3 text-sm text-muted">{day.holidayName}</p> : null}
          <div className="grid grid-cols-2 gap-3">
            {[
              ['Punched in', day.startedAt],
              ['Punched out', day.endedAt],
            ].map(([label, at]) => (
              <div key={label}>
                <p className="text-xs text-muted">{label}</p>
                <p className="text-lg font-bold tabular-nums">{istTime(at)}</p>
              </div>
            ))}
          </div>
          {hoursBetween(day.startedAt, day.endedAt) ? <p className="mt-3 text-sm text-muted">Worked {hoursBetween(day.startedAt, day.endedAt)}</p> : null}
          {day.notes.map((n) => (
            <p key={n} className="mt-2 text-sm">
              {n}
            </p>
          ))}
          {day.shift ? <p className="mt-2 text-xs text-muted">Shift: {day.shift}</p> : null}
        </Panel>
      ) : (
        <p className="text-center text-sm text-muted">Choose a day to see its times and notes.</p>
      )}
    </SideDrawer>
  )
}

/* ── How fresh the copy is ──────────────────────────────────────────────── */
function SyncBar({ onCopied }) {
  const [sync, setSync] = useState(null)
  const [error, setError] = useState(null)
  const read = useCallback(
    () =>
      apiClient
        .get('/attendance/sync')
        .then((res) => setSync(res.data.data))
        .catch((err) => setError(getApiErrorMessage(err, 'Could not read the HRMS status'))),
    [],
  )
  useEffect(() => {
    read()
  }, [read])
  // While a copy runs, look every 3 seconds; when it ends, show the new attendance.
  const running = !!sync?.running
  useEffect(() => {
    if (!running) return undefined
    const t = setInterval(read, 3000)
    return () => {
      clearInterval(t)
      onCopied()
    }
  }, [running, read, onCopied])

  const start = () => {
    setError(null)
    apiClient
      .post('/attendance/sync')
      .then((res) => setSync(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Could not start')))
  }
  const problem = error ?? (sync?.enabled === false ? 'The HRMS login is not set on this server.' : sync?.lastError)
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-card bg-card px-4 py-3 shadow-soft">
      <div className="text-sm">
        <p className="font-medium">
          {running ? 'Copying from the HRMS…' : sync?.lastOkAt ? `Last copied ${istToday(new Date(sync.lastOkAt)) === istToday() ? 'today' : istToday(new Date(sync.lastOkAt))} at ${istTime(sync.lastOkAt)}` : 'Not copied from the HRMS yet'}
        </p>
        {problem && !running ? <p className="text-bad">{problem}</p> : <p className="text-muted">Copied every 10 minutes. To correct a day, change it in the HRMS.</p>}
      </div>
      <Button variant="secondary" onClick={start} loading={running} disabled={!sync?.enabled}>
        <IconRefresh className="h-4 w-4" /> Sync now
      </Button>
    </div>
  )
}

/* ── Day view ────────────────────────────────────────────────────────────── */
function DayView() {
  const [day, setDay] = useState(istToday())
  const [result, setResult] = useState(null)
  const [card, setCard] = useState('')
  const [role, setRole] = useState('')
  const [q, setQ] = useState('')
  const [person, setPerson] = useState(null)
  const [tick, setTick] = useState(0)
  const key = `${day}|${tick}`
  const data = result?.key === key ? result.data : null
  useEffect(() => {
    let alive = true
    apiClient
      .get('/attendance/team', { params: { date: day } })
      .then((res) => alive && setResult({ key, data: res.data.data }))
      .catch((err) => alive && setResult({ key, data: { rows: [], error: getApiErrorMessage(err, 'Could not load attendance') } }))
    return () => {
      alive = false
    }
  }, [key, day])

  const byRole = useMemo(() => (data?.rows ?? []).filter((r) => !role || r.user.role === role), [data, role])
  const counts = useMemo(() => {
    const c = {}
    for (const r of byRole) c[bucketOf(r.state)] = (c[bucketOf(r.state)] ?? 0) + 1
    return c
  }, [byRole])
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    // One row per person — keyed by their id (every row shares the day's date).
    return byRole.filter((r) => (!card || bucketOf(r.state) === card) && (!t || [r.user.name, r.user.employeeId, r.user.hrmsName].some((x) => x?.toLowerCase().includes(t)))).map((r) => ({ ...r, id: r.user.id }))
  }, [byRole, card, q])

  const copied = useCallback(() => setTick((t) => t + 1), [])
  const today = istToday()
  const columns = [
    { key: 'person', header: 'Person', render: (r) => <Person user={r.user} /> },
    { key: 'id', header: 'Employee ID', render: (r) => <HrmsId user={r.user} /> },
    { key: 'start', header: 'In', render: (r) => <Clock at={r.startedAt} /> },
    { key: 'end', header: 'Out', render: (r) => <Clock at={r.endedAt} /> },
    { key: 'hours', header: 'Worked', render: (r) => <span className="tabular-nums text-sm">{hoursBetween(r.startedAt, r.endedAt) ?? '—'}</span> },
    {
      key: 'state',
      header: 'Day',
      render: (r) => (
        <div className="space-y-1">
          <StatePill day={r} />
          {r.notes.map((n) => (
            <p key={n} className="text-xs text-muted">
              {n}
            </p>
          ))}
        </div>
      ),
    },
  ]
  const mobileCard = (r) => (
    <button type="button" onClick={() => setPerson(r.user)} className="block w-full rounded-card bg-card p-4 text-left shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <Person user={r.user} />
        <StatePill day={r} />
      </div>
      <p className="mt-2 text-sm tabular-nums text-muted">
        {r.problem ? PROBLEM_TEXT[r.problem] : `${istTime(r.startedAt)} – ${istTime(r.endedAt)}`}
      </p>
    </button>
  )

  return (
    <>
      <SyncBar onCopied={copied} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-btn bg-card p-1 shadow-soft">
          <button type="button" onClick={() => setDay(shiftDay(day, -1))} className="btn btn-ghost btn-sm btn-square" aria-label="Previous day">
            <IconChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-56 text-center text-sm font-bold">{day === today ? `Today, ${longDay(day)}` : longDay(day)}</span>
          <button type="button" onClick={() => setDay(shiftDay(day, 1))} disabled={day >= today} className="btn btn-ghost btn-sm btn-square" aria-label="Next day">
            <IconChevronRight className="h-4 w-4" />
          </button>
        </div>
        {day !== today ? (
          <Button variant="ghost" onClick={() => setDay(today)}>
            Back to today
          </Button>
        ) : null}
      </div>
      {data?.error ? <p className="mb-4 rounded-btn bg-bad-tint px-4 py-2 text-sm text-bad">{data.error}</p> : null}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {CARDS.map((c) => (
          <SummaryTile key={c.key} icon={c.icon} tone={c.tone} label={c.label} value={data ? (counts[c.key] ?? 0) : null} active={card === c.key} onClick={() => setCard(card === c.key ? '' : c.key)} />
        ))}
      </div>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Role">
          {ROLE_FILTERS.map((r) => (
            <button
              key={r.key || 'all'}
              type="button"
              onClick={() => setRole(r.key)}
              aria-pressed={role === r.key}
              className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${role === r.key ? 'border-fiber bg-fiber-tint font-medium text-fiber' : 'border-line bg-card text-muted hover:text-ink'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="w-full lg:max-w-xs">
          <SearchInput value={q} onChange={setQ} placeholder="Search a name or employee ID" />
        </div>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        loading={!data}
        onRowClick={(r) => setPerson(r.user)}
        renderCard={mobileCard}
        emptyState={<EmptyBox icon={IconUsers} title="Nobody here" body={card || role || q ? 'Try another card, role or search.' : 'Technicians, area heads, sales executives and team leaders appear here.'} />}
      />
      {person ? <PersonDrawer person={person} onClose={() => setPerson(null)} /> : null}
    </>
  )
}

export default function AttendancePage() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Attendance" sub="From the HRMS: punches, leave and days off. People are matched by employee ID." />
      <DayView />
    </div>
  )
}
