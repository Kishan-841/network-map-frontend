'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { useAuthStore } from '@/stores/auth-store'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchInput } from '@/components/ui/SearchInput'
import { EmptyBox, SkeletonRows } from '@/components/field/FieldParts'
import TrackingMap from '@/components/tracking/TrackingMap'
import { PersonSearchSelect } from '@/components/tracking/PersonSearchSelect'
import { IconChevronLeft, IconChevronRight, IconPin, IconRefresh, IconUsers, IconWarn } from '@/components/ui/icons'
import { agoText, isStale, kmText, timeline } from '@/lib/tracking-view'
import { istToday } from '@/lib/attendance'

/**
 * Team on map (part 7, spec docs/superpowers/specs/2026-11-30-technicians-07-tracking-design.md):
 * each technician's last location with "__ min ago" (red after 30 min), today's distance; click
 * one for their day — places, dashed route, gaps. Admin: every technician; area head: theirs.
 * Technicians send a point every 15 minutes, so the list refreshes once a minute while visible.
 */
const EVERY_MS = 60_000
const shiftDay = (day, by) => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86400_000).toISOString().slice(0, 10)
const dayTitle = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

function useTeam() {
  const [state, setState] = useState({ data: null, error: null, at: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => document.visibilityState === 'visible' && setTick((t) => t + 1), EVERY_MS)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    let alive = true
    apiClient
      .get('/tracking/team')
      .then((res) => alive && setState({ data: res.data.data, error: null, at: new Date() }))
      .catch((err) => alive && setState((s) => ({ ...s, error: getApiErrorMessage(err, 'Could not load your team') })))
    return () => {
      alive = false
    }
  }, [tick])
  return { ...state, refresh: () => setTick((t) => t + 1) }
}

function useDay(userId, day) {
  const [result, setResult] = useState(null)
  const key = `${userId}|${day}`
  useEffect(() => {
    if (!userId) return
    let alive = true
    apiClient
      .get('/tracking/day', { params: { userId, date: day } })
      .then((res) => alive && setResult({ key, data: res.data.data }))
      .catch((err) => alive && setResult({ key, error: getApiErrorMessage(err, 'Could not load the route') }))
    return () => {
      alive = false
    }
  }, [key, userId, day])
  return result?.key === key ? result : null
}

function TeamList({ rows, now, onPick }) {
  const [q, setQ] = useState('')
  const t = q.trim().toLowerCase()
  const shown = rows.filter((r) => !t || r.user.name.toLowerCase().includes(t))
  const stale = rows.filter((r) => isStale(r.last?.at, now)).length
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-card bg-card p-3 shadow-soft">
          <p className="text-2xl font-bold tabular-nums">{rows.length - stale}</p>
          <p className="text-xs text-muted">Seen in the last 30 min</p>
        </div>
        <div className="rounded-card bg-card p-3 shadow-soft">
          <p className={`text-2xl font-bold tabular-nums ${stale ? 'text-bad' : ''}`}>{stale}</p>
          <p className="text-xs text-muted">Not seen for 30 min+</p>
        </div>
      </div>
      {rows.length > 6 ? <SearchInput value={q} onChange={setQ} placeholder="Search technician" /> : null}
      <ul className="divide-y divide-line overflow-hidden rounded-card bg-card shadow-soft">
        {shown.map((r) => {
          const s = isStale(r.last?.at, now)
          return (
            <li key={r.user.id}>
              <button type="button" onClick={() => onPick(r.user.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-line/30">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${s ? 'bg-bad' : 'bg-ok'}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.user.name}</span>
                  <span className={`block truncate text-xs ${s ? 'text-bad' : 'text-muted'}`}>
                    {r.last ? `Last seen ${agoText(r.last.at, now)}` : 'No location yet'}
                    {r.today ? ` · ${kmText(r.today.distanceMeters)} today` : ''}
                  </span>
                </span>
                <IconChevronRight className="h-4 w-4 text-faint" />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function DayPanel({ day, result, focus, setFocus, name }) {
  const d = result?.data
  const items = useMemo(() => (d ? timeline(d.places, d.gaps) : []), [d])
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-bold">
        {d?.user.name ?? name ?? 'Route'} <span className="font-normal text-muted">· {day === istToday() ? 'today' : dayTitle(day)}</span>
      </h2>
      {result?.error ? (
        <p className="text-sm text-bad">{result.error}</p>
      ) : !d ? (
        <SkeletonRows rows={4} />
      ) : d.places.length === 0 ? (
        <EmptyBox icon={IconPin} title="No locations on this day" body="Points come in every 15 minutes between punch in and punch out (HRMS). Try another date." />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[
              [kmText(d.distanceMeters), 'Distance (approx.)'],
              [d.places.length, d.places.length === 1 ? 'Place' : 'Places'],
              [d.gaps.length, d.gaps.length === 1 ? 'Gap' : 'Gaps'],
            ].map(([v, l]) => (
              <div key={l} className="rounded-card bg-card p-3 shadow-soft">
                <p className={`text-xl font-bold tabular-nums ${l.startsWith('Gap') && d.gaps.length ? 'text-bad' : ''}`}>{v}</p>
                <p className="text-xs text-muted">{l}</p>
              </div>
            ))}
          </div>
          <ol className="divide-y divide-line overflow-hidden rounded-card bg-card shadow-soft">
            {items.map((it) => (
              <li key={it.key}>
                <button
                  type="button"
                  disabled={it.kind !== 'place'}
                  onMouseEnter={() => it.kind === 'place' && setFocus(it.index)}
                  onMouseLeave={() => setFocus(null)}
                  onClick={() => it.kind === 'place' && setFocus(it.index)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left ${it.kind === 'place' ? 'hover:bg-line/30' : ''} ${focus === it.index && it.kind === 'place' ? 'bg-fiber-tint/40' : ''}`}
                >
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${it.kind === 'gap' ? 'bg-bad-tint text-bad' : 'bg-fiber-tint text-fiber'}`}>
                    {it.kind === 'gap' ? <IconWarn className="h-3.5 w-3.5" /> : it.index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-sm font-medium ${it.kind === 'gap' ? 'text-bad' : ''}`}>{it.title}</span>
                    <span className="block text-xs text-muted">{it.sub}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}

export default function TrackingPage() {
  const role = useAuthStore((s) => s.user?.role)
  const team = useTeam()
  const [picked, setPicked] = useState(null)
  const [day, setDay] = useState(istToday())
  const [focus, setFocus] = useState(null)
  const result = useDay(picked, day)
  const rows = useMemo(() => team.data?.rows ?? [], [team.data])
  const now = team.at ?? null
  // Picking a person keeps the chosen date; clearing goes back to the team view.
  const pick = useCallback((id) => {
    setPicked(id)
    setFocus(null)
  }, [])
  const people = useMemo(
    () => rows.map((r) => ({ id: r.user.id, name: r.user.name, hint: r.last ? agoText(r.last.at, now ?? undefined) : 'no location yet', stale: isStale(r.last?.at, now ?? undefined) })),
    [rows, now],
  )
  const pickedName = rows.find((r) => r.user.id === picked)?.user.name

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Team on map"
        sub={role === 'ADMIN' ? 'Every technician’s last location and route — a point every 15 minutes during the working day.' : 'Your technicians’ last location and route — a point every 15 minutes during the working day.'}
        action={
          <button type="button" onClick={team.refresh} className="inline-flex items-center gap-2 rounded-btn bg-card px-3 py-2 text-sm text-muted shadow-soft hover:text-ink">
            <IconRefresh className="h-4 w-4" />
            {team.at ? `Updated ${team.at.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : 'Loading…'}
          </button>
        }
      />
      {team.error ? <p className="mb-4 rounded-btn bg-bad-tint px-4 py-3 text-sm text-bad">{team.error}</p> : null}
      {!team.data ? (
        <SkeletonRows rows={6} />
      ) : rows.length === 0 ? (
        <EmptyBox icon={IconUsers} title="No technicians yet" body={role === 'ADMIN' ? 'Create technicians on Users.' : 'Technicians linked to you appear here.'} />
      ) : (
        <>
          {/* Pick a technician and a date → their route that day (owner, 30 Nov 2026). Nobody picked → the whole team now. */}
          <div className="mb-4 grid gap-3 rounded-card bg-card p-4 shadow-soft md:grid-cols-[1fr_auto]">
            <div>
              <label htmlFor="person-search" className="mb-1.5 block text-sm font-medium">
                Technician
              </label>
              <PersonSearchSelect people={people} value={picked} onChange={pick} placeholder={`Search ${rows.length} technician${rows.length === 1 ? '' : 's'}…`} />
            </div>
            <div>
              <label htmlFor="track-date" className="mb-1.5 block text-sm font-medium">
                Date
              </label>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setDay(shiftDay(day, -1))} disabled={!picked} className="btn btn-ghost btn-square h-12 min-h-12" aria-label="Previous day">
                  <IconChevronLeft className="h-4 w-4" />
                </button>
                <input
                  id="track-date"
                  type="date"
                  value={day}
                  max={istToday()}
                  disabled={!picked}
                  onChange={(e) => e.target.value && setDay(e.target.value > istToday() ? istToday() : e.target.value)}
                  className="h-12 rounded-btn border border-line bg-card px-3 text-[15px] outline-none focus:border-fiber disabled:opacity-50"
                />
                <button type="button" onClick={() => setDay(shiftDay(day, 1))} disabled={!picked || day >= istToday()} className="btn btn-ghost btn-square h-12 min-h-12" aria-label="Next day">
                  <IconChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
            {!picked ? <p className="text-xs text-muted md:col-span-2">Showing everyone’s last location. Pick a technician to see their route on a date.</p> : null}
          </div>

          <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
            <div className="order-2 lg:order-1">
              {picked ? <DayPanel day={day} result={result} focus={focus} setFocus={setFocus} name={pickedName} /> : <TeamList rows={rows} now={now} onPick={pick} />}
            </div>
            <div className="order-1 lg:order-2">
              {picked ? (
                <TrackingMap places={result?.data?.places ?? []} focus={focus} fitKey={`day|${picked}|${day}|${result?.data ? 'ok' : ''}`} className="h-[360px] lg:h-[620px]" />
              ) : (
                <TrackingMap rows={rows} now={now} onPick={pick} fitKey="team" className="h-[360px] lg:h-[620px]" />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
