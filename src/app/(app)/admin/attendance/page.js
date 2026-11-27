'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { SearchInput } from '@/components/ui/SearchInput'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyBox, Panel, PhotoTile, PlaceLink, SideDrawer, StatusPill, SummaryTile, TONES } from '@/components/field/FieldParts'
import {
  IconCalendar,
  IconCalendarCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconHourglass,
  IconOkCircle,
  IconSun,
  IconTrash,
  IconUsers,
  IconXCircle,
} from '@/components/ui/icons'
import { ROLE_LABELS } from '@/lib/roles'
import { STATE_TEXT, WEEKDAY_NAMES, bucketOf, hoursBetween, istMonth, istTime, istToday, monthGrid, shiftMonth, stateTone } from '@/lib/attendance'

/**
 * Attendance for the admin (spec docs/superpowers/specs/2026-11-27-technicians-02-attendance-design.md):
 * one day across technicians, area heads, sales executives and team leaders; a person's
 * month (with marking) in the drawer; the off days the admin chooses.
 * Working day 09:30–18:00, on time until 10:00.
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
  { key: 'late', label: 'Late', icon: IconHourglass, tone: 'warn' },
  { key: 'absent', label: 'Absent', icon: IconXCircle, tone: 'bad' },
  { key: 'notStarted', label: 'Not started yet', icon: IconCalendar, tone: 'muted' },
  { key: 'off', label: 'Off', icon: IconSun, tone: 'muted' },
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

function Clock({ at, photo, lat, lng, label }) {
  if (!at) return <span className="text-faint">—</span>
  return (
    <div className="flex items-center gap-2.5">
      {photo ? (
        <a href={photo} target="_blank" rel="noreferrer" title={`${label} selfie`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link */}
          <img src={photo} alt={`${label} selfie`} className="h-9 w-9 rounded-full object-cover ring-2 ring-card" />
        </a>
      ) : null}
      <div>
        <p className="font-bold tabular-nums">{istTime(at)}</p>
        <PlaceLink lat={lat} lng={lng}>Where</PlaceLink>
      </div>
    </div>
  )
}

/* ── A person's month, in the drawer ─────────────────────────────────────── */
function PersonDrawer({ person, onClose, onChanged }) {
  const [month, setMonth] = useState(istMonth())
  const [data, setData] = useState(null)
  const [picked, setPicked] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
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
  const tally = useMemo(() => {
    const t = { present: 0, late: 0, absent: 0 }
    for (const d of days ?? []) {
      const b = bucketOf(d.state)
      if (b === 'present' || b === 'late') t.present += 1
      if (d.late) t.late += 1
      if (b === 'absent') t.absent += 1
    }
    return t
  }, [days])

  const mark = async (status) => {
    setError(null)
    if (!reason.trim()) return setError('Write why — it is kept with the day.')
    setBusy(true)
    try {
      await apiClient.put('/attendance/override', { userId: person.id, date: picked, status, reason: reason.trim() })
      setReason('')
      load()
      onChanged()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SideDrawer open onClose={onClose} title={person.name} subtitle={ROLE_LABELS[person.role] ?? person.role}>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="btn btn-ghost btn-sm btn-square" aria-label="Previous month">
          <IconChevronLeft className="h-4 w-4" />
        </button>
        <p className="font-bold">{monthTitle(month)}</p>
        <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= istMonth()} className="btn btn-ghost btn-sm btn-square" aria-label="Next month">
          <IconChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          ['Present', tally.present, 'ok'],
          ['Late', tally.late, 'warn'],
          ['Absent', tally.absent, 'bad'],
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
                  {v?.overrideStatus ? <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-fiber" aria-label="marked" /> : null}
                </button>
              )
            })}
          </div>
        ))}
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted">
          {[
            ['ok', 'Present'],
            ['warn', 'Late / left early / not ended'],
            ['bad', 'Absent'],
            ['muted', 'Off'],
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
            <div className="space-y-1.5">
              <PhotoTile url={day.startPhotoUrl} label={`Started ${istTime(day.startedAt)}`} aspect="aspect-square" empty={day.startedAt ? 'Selfie deleted' : 'Did not start'} />
              <PlaceLink lat={day.startLat} lng={day.startLng}>Where they started</PlaceLink>
            </div>
            <div className="space-y-1.5">
              <PhotoTile url={day.endPhotoUrl} label={`Ended ${istTime(day.endedAt)}`} aspect="aspect-square" empty={day.endedAt ? 'Selfie deleted' : 'Did not end'} />
              <PlaceLink lat={day.endLat} lng={day.endLng}>Where they ended</PlaceLink>
            </div>
          </div>
          {hoursBetween(day.startedAt, day.endedAt) ? <p className="mt-3 text-sm text-muted">Worked {hoursBetween(day.startedAt, day.endedAt)}</p> : null}
          {day.overrideStatus ? (
            <p className="mt-3 rounded-btn bg-fiber-tint px-3 py-2 text-sm text-fiber">
              {day.overrideStatus === 'PRESENT' ? 'Marked present' : 'Marked absent'} by {day.overrideBy?.name ?? 'someone'}: “{day.overrideReason}”
            </p>
          ) : null}
          {day.date <= today ? (
            <div className="mt-4 space-y-2 border-t border-line pt-4">
              <Textarea id="att-reason" label="Correct this day" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why — e.g. was at the POP, phone was dead" maxLength={500} />
              {error ? <p className="text-sm text-bad">{error}</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button loading={busy} onClick={() => mark('PRESENT')}>
                  Mark present
                </Button>
                <Button variant="secondary" loading={busy} onClick={() => mark('ABSENT')}>
                  Mark absent
                </Button>
                {day.overrideStatus ? (
                  <Button variant="ghost" loading={busy} onClick={() => mark(null)}>
                    Remove the mark
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </Panel>
      ) : (
        <p className="text-center text-sm text-muted">Choose a day to see its selfies and times.</p>
      )}
    </SideDrawer>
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
      .catch(() => alive && setResult({ key, data: { rows: [] } }))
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
    return byRole.filter((r) => (!card || bucketOf(r.state) === card) && (!t || r.user.name.toLowerCase().includes(t))).map((r) => ({ ...r, id: r.user.id }))
  }, [byRole, card, q])

  const today = istToday()
  const columns = [
    { key: 'person', header: 'Person', render: (r) => <Person user={r.user} /> },
    { key: 'start', header: 'Started', render: (r) => <Clock at={r.startedAt} photo={r.startPhotoUrl} lat={r.startLat} lng={r.startLng} label="Start" /> },
    { key: 'end', header: 'Ended', render: (r) => <Clock at={r.endedAt} photo={r.endPhotoUrl} lat={r.endLat} lng={r.endLng} label="End" /> },
    { key: 'hours', header: 'Worked', render: (r) => <span className="tabular-nums text-sm">{hoursBetween(r.startedAt, r.endedAt) ?? '—'}</span> },
    { key: 'state', header: 'Day', render: (r) => <StatePill day={r} /> },
  ]
  const mobileCard = (r) => (
    <button type="button" onClick={() => setPerson(r.user)} className="block w-full rounded-card bg-card p-4 text-left shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <Person user={r.user} />
        <StatePill day={r} />
      </div>
      <p className="mt-2 text-sm tabular-nums text-muted">
        {istTime(r.startedAt)} – {istTime(r.endedAt)}
      </p>
    </button>
  )

  return (
    <>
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
      {data?.off ? (
        <p className="mb-4 rounded-btn bg-line/50 px-4 py-2 text-sm text-muted">{data.holidayName ? `Holiday: ${data.holidayName}` : 'Weekly off'} — nobody is marked absent.</p>
      ) : null}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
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
          <SearchInput value={q} onChange={setQ} placeholder="Search a person" />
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
      {person ? <PersonDrawer person={person} onClose={() => setPerson(null)} onChanged={() => setTick((t) => t + 1)} /> : null}
    </>
  )
}

/* ── Off days ────────────────────────────────────────────────────────────── */
function OffDays() {
  const [weeklyOff, setWeeklyOff] = useState(null)
  const [holidays, setHolidays] = useState(null)
  const [form, setForm] = useState({ date: '', name: '' })
  const [error, setError] = useState(null)
  const load = useCallback(() => {
    apiClient.get('/attendance/settings').then((res) => setWeeklyOff(res.data.data.weeklyOff)).catch(() => setWeeklyOff([]))
    apiClient.get('/attendance/holidays').then((res) => setHolidays(res.data.data)).catch(() => setHolidays([]))
  }, [])
  useEffect(load, [load])

  const toggle = async (n) => {
    const next = weeklyOff.includes(n) ? weeklyOff.filter((x) => x !== n) : [...weeklyOff, n]
    setError(null)
    try {
      const res = await apiClient.put('/attendance/settings', { weeklyOff: next })
      setWeeklyOff(res.data.data.weeklyOff)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save'))
    }
  }
  const add = async (e) => {
    e.preventDefault()
    setError(null)
    try {
      await apiClient.post('/attendance/holidays', form)
      setForm({ date: '', name: '' })
      load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not add the holiday'))
    }
  }
  const remove = async (id) => {
    try {
      await apiClient.delete(`/attendance/holidays/${id}`)
      load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not remove it'))
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Weekly off">
        <p className="mb-4 text-sm text-muted">These days never count as absent. Nothing is off until you choose.</p>
        <div className="flex flex-wrap gap-2">
          {WEEKDAY_NAMES.map((name, n) => {
            const on = weeklyOff?.includes(n)
            return (
              <button
                key={name}
                type="button"
                disabled={!weeklyOff}
                onClick={() => toggle(n)}
                aria-pressed={on}
                className={`min-w-24 rounded-full border px-4 py-2 text-sm transition-colors ${on ? 'border-fiber bg-fiber text-on-fiber font-medium' : 'border-line bg-card text-ink hover:border-fiber'}`}
              >
                {name}
              </button>
            )
          })}
        </div>
      </Panel>
      <Panel title="Holidays">
        <form onSubmit={add} className="mb-4 grid grid-cols-[1fr_1.4fr_auto] items-end gap-2">
          <Input id="hol-date" type="date" label="Date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} required />
          <Input id="hol-name" label="Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Diwali" required maxLength={100} />
          <Button type="submit">Add</Button>
        </form>
        {error ? <p className="mb-3 text-sm text-bad">{error}</p> : null}
        {!holidays ? null : holidays.length === 0 ? (
          <p className="rounded-btn border border-dashed border-line px-4 py-6 text-center text-sm text-muted">No holidays yet.</p>
        ) : (
          <ul className="divide-y divide-line/70">
            {holidays.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 flex-col items-center justify-center rounded-btn bg-fiber-tint text-fiber">
                    <span className="text-[10px] font-medium uppercase leading-none">{new Date(h.date).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}</span>
                    <span className="text-sm font-bold leading-tight">{new Date(h.date).getUTCDate()}</span>
                  </span>
                  <span className="font-medium">{h.name}</span>
                </div>
                <button type="button" onClick={() => remove(h.id)} className="btn btn-ghost btn-sm btn-square text-bad" aria-label={`Remove ${h.name}`}>
                  <IconTrash className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}

const TABS = [
  { key: 'day', label: 'Day', icon: IconCalendarCheck },
  { key: 'off', label: 'Off days', icon: IconSun },
]

export default function AttendancePage() {
  const [tab, setTab] = useState('day')
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Attendance" sub="Who started and ended their day, with a selfie and location. Working day 09:30–18:00, on time until 10:00." />
      <nav aria-label="Attendance views" className="mb-5 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-current={tab === t.key ? 'page' : undefined}
            className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${tab === t.key ? 'border-fiber text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            <t.icon className="h-4 w-4" strokeWidth={1.8} />
            {t.label}
          </button>
        ))}
      </nav>
      {tab === 'day' ? <DayView /> : <OffDays />}
    </div>
  )
}
