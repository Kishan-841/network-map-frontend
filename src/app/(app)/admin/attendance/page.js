'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { ROLE_LABELS } from '@/lib/roles'
import { STATE_CHIP, STATE_TEXT, WEEKDAY_NAMES, istMonth, istTime, istToday, mapsLink, monthGrid, shiftMonth } from '@/lib/attendance'

/**
 * Attendance for the admin (spec docs/superpowers/specs/2026-11-27-technicians-02-attendance-design.md):
 * a day across every technician / area head / sales executive / team leader, one person's
 * month with marking, and the off days the admin chooses (weekly off + holidays).
 */
const TABS = [
  { key: 'day', label: 'Day' },
  { key: 'person', label: 'Person' },
  { key: 'off', label: 'Off days' },
]
const ROLES = ['TECHNICIAN', 'AREA_HEAD', 'SALES_EXECUTIVE', 'TEAM_LEADER']
const dmy = (day) => day.split('-').reverse().join('/')

function StateChip({ state }) {
  if (!STATE_TEXT[state]) return <span className="text-faint">—</span>
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${STATE_CHIP[state]}`}>{STATE_TEXT[state]}</span>
}

function Selfie({ url, label }) {
  if (!url) return null
  return (
    <a href={url} target="_blank" rel="noreferrer" title={label}>
      {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link */}
      <img src={url} alt={label} className="h-9 w-9 rounded-full object-cover" />
    </a>
  )
}

function Place({ lat, lng }) {
  const href = mapsLink(lat, lng)
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className="text-xs text-primary underline">
      Map
    </a>
  ) : null
}

function DayTab({ onOpenPerson }) {
  const [day, setDay] = useState(istToday())
  const [role, setRole] = useState('')
  // Kept with the day it is for, so switching days shows "Loading…" without a reset.
  const [result, setResult] = useState(null)
  const data = result?.day === day ? result.data : null
  const [error, setError] = useState(null)
  useEffect(() => {
    let alive = true
    apiClient
      .get('/attendance/team', { params: { date: day } })
      .then((res) => alive && setResult({ day, data: res.data.data }))
      .catch((err) => alive && setError(getApiErrorMessage(err, 'Could not load attendance')))
    return () => {
      alive = false
    }
  }, [day])
  const rows = (data?.rows ?? []).filter((r) => !role || r.user.role === role)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Input id="att-day" type="date" label="Day" value={day} max={istToday()} onChange={(e) => e.target.value && setDay(e.target.value)} />
        <Select id="att-role" label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Everyone</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </Select>
        {data?.off ? <p className="pb-2 text-sm text-muted">{data.holidayName ?? 'Weekly off'}</p> : null}
      </div>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {!data ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted">Nobody to show.</p>
      ) : (
        <div className="overflow-x-auto rounded-card bg-card shadow-soft">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-3">Person</th>
                <th className="px-4 py-3">Started</th>
                <th className="px-4 py-3">Ended</th>
                <th className="px-4 py-3">Day</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.user.id} className="border-b border-line/60 last:border-0">
                  <td className="px-4 py-3">
                    <button type="button" className="font-bold hover:underline" onClick={() => onOpenPerson(r.user)}>
                      {r.user.name}
                    </button>
                    <p className="text-xs text-muted">{ROLE_LABELS[r.user.role] ?? r.user.role}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Selfie url={r.startPhotoUrl} label="Start selfie" />
                      <span className="font-mono">{istTime(r.startedAt)}</span>
                      <Place lat={r.startLat} lng={r.startLng} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Selfie url={r.endPhotoUrl} label="End selfie" />
                      <span className="font-mono">{istTime(r.endedAt)}</span>
                      <Place lat={r.endLat} lng={r.endLng} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StateChip state={r.state} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function PersonTab({ person, onPick }) {
  const [people, setPeople] = useState([])
  const [month, setMonth] = useState(istMonth())
  const [data, setData] = useState(null)
  const [picked, setPicked] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  // The people to choose from: today's day view lists everyone in the attendance roles.
  useEffect(() => {
    apiClient
      .get('/attendance/team', { params: { date: istToday() } })
      .then((res) => setPeople(res.data.data.rows.map((r) => r.user)))
      .catch(() => {})
  }, [])

  const load = useCallback(() => {
    if (!person) return
    apiClient
      .get('/attendance/calendar', { params: { userId: person.id, month } })
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load the month')))
  }, [person, month])
  useEffect(load, [load])

  const byDay = new Map((data?.days ?? []).map((d) => [d.date, d]))
  const day = picked ? byDay.get(picked) : null

  const mark = async (status) => {
    setError(null)
    if (!reason.trim()) return setError('Write why — it is kept with the day.')
    setBusy(true)
    try {
      await apiClient.put('/attendance/override', { userId: person.id, date: picked, status, reason: reason.trim() })
      setReason('')
      load()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Select id="att-person" label="Person" value={person?.id ?? ''} onChange={(e) => onPick(people.find((p) => p.id === e.target.value) ?? null)}>
          <option value="">Choose someone…</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — {ROLE_LABELS[p.role] ?? p.role}
            </option>
          ))}
        </Select>
        <div className="flex items-center gap-2 pb-1">
          <Button variant="secondary" onClick={() => setMonth(shiftMonth(month, -1))}>
            ‹
          </Button>
          <span className="min-w-24 text-center font-mono">{month}</span>
          <Button variant="secondary" onClick={() => setMonth(shiftMonth(month, 1))}>
            ›
          </Button>
        </div>
      </div>
      {!person ? (
        <p className="text-sm text-muted">Choose a person to see their month.</p>
      ) : !data ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="rounded-card bg-card p-4 shadow-soft">
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            {monthGrid(month).map((week, i) => (
              <div key={i} className="mt-1 grid grid-cols-7 gap-1">
                {week.map((d, j) => {
                  const v = d && byDay.get(d)
                  return d ? (
                    <button
                      key={j}
                      type="button"
                      onClick={() => setPicked(d)}
                      title={v ? STATE_TEXT[v.state] : ''}
                      className={`h-10 rounded-btn text-sm ${v && STATE_TEXT[v.state] ? STATE_CHIP[v.state] : ''} ${picked === d ? 'ring-2 ring-ink' : ''}`}
                    >
                      {Number(d.slice(8))}
                    </button>
                  ) : (
                    <div key={j} />
                  )
                })}
              </div>
            ))}
          </div>
          <div className="rounded-card bg-card p-4 shadow-soft">
            {!day ? (
              <p className="text-sm text-muted">Click a day.</p>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-bold">{dmy(day.date)}</p>
                  <StateChip state={day.state} />
                </div>
                {day.holidayName ? <p className="text-sm text-muted">{day.holidayName}</p> : null}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="flex items-center gap-2">
                    <Selfie url={day.startPhotoUrl} label="Start selfie" />
                    <div>
                      <p className="text-xs text-muted">Started</p>
                      <p className="font-mono">{istTime(day.startedAt)}</p>
                      <Place lat={day.startLat} lng={day.startLng} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Selfie url={day.endPhotoUrl} label="End selfie" />
                    <div>
                      <p className="text-xs text-muted">Ended</p>
                      <p className="font-mono">{istTime(day.endedAt)}</p>
                      <Place lat={day.endLat} lng={day.endLng} />
                    </div>
                  </div>
                </div>
                {day.overrideStatus ? (
                  <p className="text-sm">
                    {day.overrideStatus === 'PRESENT' ? 'Marked present' : 'Marked absent'} by {day.overrideBy?.name ?? 'someone'}: “{day.overrideReason}”
                  </p>
                ) : null}
                {day.date <= istToday() ? (
                  <div className="space-y-2 border-t border-line pt-3">
                    <Input id="att-reason" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Was at the POP, phone was dead" maxLength={500} />
                    {error ? <p className="text-sm text-bad">{error}</p> : null}
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" loading={busy} onClick={() => mark('PRESENT')}>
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
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function OffDaysTab() {
  const [weeklyOff, setWeeklyOff] = useState([])
  const [holidays, setHolidays] = useState([])
  const [form, setForm] = useState({ date: '', name: '' })
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const load = useCallback(() => {
    apiClient.get('/attendance/settings').then((res) => setWeeklyOff(res.data.data.weeklyOff)).catch(() => {})
    apiClient.get('/attendance/holidays').then((res) => setHolidays(res.data.data)).catch(() => {})
  }, [])
  useEffect(load, [load])

  const toggle = async (n) => {
    const next = weeklyOff.includes(n) ? weeklyOff.filter((x) => x !== n) : [...weeklyOff, n]
    setError(null)
    try {
      const res = await apiClient.put('/attendance/settings', { weeklyOff: next })
      setWeeklyOff(res.data.data.weeklyOff)
      setSaved(true)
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
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3 rounded-card bg-card p-4 shadow-soft">
        <h2 className="font-bold">Weekly off</h2>
        <p className="text-sm text-muted">These weekdays never count as absent. Nothing is set until you choose.</p>
        <div className="flex flex-wrap gap-2">
          {WEEKDAY_NAMES.map((name, n) => (
            <label key={name} className="flex cursor-pointer items-center gap-2 rounded-btn border border-line px-3 py-2 text-sm">
              <input type="checkbox" className="checkbox checkbox-sm" checked={weeklyOff.includes(n)} onChange={() => toggle(n)} />
              {name}
            </label>
          ))}
        </div>
        {saved ? <p className="text-xs text-ok">Saved.</p> : null}
      </div>
      <div className="space-y-3 rounded-card bg-card p-4 shadow-soft">
        <h2 className="font-bold">Holidays</h2>
        <form onSubmit={add} className="flex flex-wrap items-end gap-2">
          <Input id="hol-date" type="date" label="Date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} required />
          <Input id="hol-name" label="Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Diwali" required maxLength={100} />
          <Button type="submit">Add</Button>
        </form>
        {error ? <p className="text-sm text-bad">{error}</p> : null}
        {holidays.length === 0 ? (
          <p className="text-sm text-muted">No holidays yet.</p>
        ) : (
          <ul className="divide-y divide-line/60">
            {holidays.map((h) => (
              <li key={h.id} className="flex items-center justify-between py-2 text-sm">
                <span>
                  <span className="font-mono">{dmy(h.date.slice(0, 10))}</span> · {h.name}
                </span>
                <Button variant="dangerGhost" onClick={() => remove(h.id)}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export default function AttendancePage() {
  const [tab, setTab] = useState('day')
  const [person, setPerson] = useState(null)
  const openPerson = (p) => {
    setPerson(p)
    setTab('person')
  }
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Attendance" sub="Start / end day of technicians, area heads, sales executives and team leaders · 09:30–18:00, on time until 10:00" />
      <nav aria-label="Attendance views" className="mb-5 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-current={tab === t.key ? 'page' : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === t.key ? 'border-primary text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {tab === 'day' ? <DayTab onOpenPerson={openPerson} /> : tab === 'person' ? <PersonTab person={person} onPick={setPerson} /> : <OffDaysTab />}
    </div>
  )
}
