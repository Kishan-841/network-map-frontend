'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { useAuthStore } from '@/stores/auth-store'
import { PageHeader } from '@/components/ui/PageHeader'
import { Panel, SkeletonRows, StatusPill, TONES } from '@/components/field/FieldParts'
import { IconClock, IconHourglass, IconOkCircle, IconRefresh, IconScissors, IconServer, IconUsers, IconWarn, IconZap } from '@/components/ui/icons'
import { ATTENDANCE_GROUPS, todayAttendance } from '@/lib/field-today'
import { istTime, istToday } from '@/lib/attendance'

/**
 * Today (owner, 30 Nov 2026): what is waiting across the field team. The admin sees the whole
 * company and the approvals; an area head sees their own technicians. Refreshes every minute
 * while the tab is visible — two light requests.
 */
const EVERY_MS = 60_000
const longDate = () => new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
const ageText = (iso) => {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600_000)
  return h >= 48 ? `${Math.floor(h / 24)} days` : `${h} h`
}

function useTodayData() {
  const [state, setState] = useState({ data: null, attendance: null, error: null, at: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => document.visibilityState === 'visible' && setTick((t) => t + 1), EVERY_MS)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    let alive = true
    Promise.all([apiClient.get('/field-today'), apiClient.get('/attendance/team', { params: { date: istToday() } })])
      .then(([s, a]) => alive && setState({ data: s.data.data, attendance: a.data.data, error: null, at: new Date() }))
      .catch((err) => alive && setState((st) => ({ ...st, error: getApiErrorMessage(err, 'Could not load today') })))
    return () => {
      alive = false
    }
  }, [tick])
  return { ...state, refresh: () => setTick((t) => t + 1) }
}

function Count({ icon: Icon, tone, value, label, href }) {
  const body = (
    <div className={`flex items-center gap-3 rounded-card bg-card p-4 shadow-soft transition-all duration-200 ${href ? 'hover:-translate-y-0.5 hover:shadow-lift' : ''}`}>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${TONES[value ? tone : 'muted'].tint}`}>
        <Icon className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-bold tabular-nums leading-tight">{value}</span>
        <span className="block truncate text-sm text-muted">{label}</span>
      </span>
    </div>
  )
  return href ? <Link href={href}>{body}</Link> : body
}

function Waiting({ pending }) {
  const total = pending.fibreCuts + pending.popReports
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">Waiting for you</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Count icon={IconScissors} tone="warn" value={pending.fibreCuts} label={pending.fibreCuts === 1 ? 'fibre cut to approve' : 'fibre cuts to approve'} href="/admin/fibre-cuts" />
        <Count icon={IconServer} tone="warn" value={pending.popReports} label={pending.popReports === 1 ? 'POP report to approve' : 'POP reports to approve'} href="/admin/pop-maintenance" />
      </div>
      {total === 0 ? <p className="mt-2 text-sm text-muted">Nothing to approve right now.</p> : null}
    </section>
  )
}

function Attention({ attention }) {
  const items = [
    // No location for 30 min in an open day (part 7): GPS off, phone off or the app stopped.
    ...(attention.silent ?? []).map((x) => ({
      key: `s${x.user.id}`,
      icon: IconWarn,
      title: `${x.user.name} — no location`,
      sub: `Nothing since ${istTime(x.since)} · ${ageText(x.since)}`,
      href: '/tracking',
    })),
    ...attention.staleJobs.map((j) => ({ key: `j${j.id}`, icon: IconZap, title: `${j.buildingName} — after part missing`, sub: `${j.createdBy.name} · ${j.zone?.name ?? ''} · open ${ageText(j.beforeAt)}`, href: '/admin/power-jobs' })),
    ...attention.staleCuts.map((c) => ({ key: `c${c.id}`, icon: IconScissors, title: `${c.routeName} — after photo missing`, sub: `${c.createdBy.name} · ${c.zone?.name ?? ''} · approved ${ageText(c.decidedAt)} ago`, href: '/admin/fibre-cuts' })),
  ]
  return (
    <section>
      <h2 className="mb-1 text-lg font-bold">Needs attention</h2>
      <p className="mb-3 text-sm text-muted">
        Technicians with no location for 30 minutes, power jobs open over {attention.staleJobHours / 24} days, and approved fibre cuts without their after photo for over {attention.staleCutHours} hours.
      </p>
      {items.length === 0 ? (
        <div className="flex items-center gap-3 rounded-card bg-card p-4 text-sm shadow-soft">
          <IconOkCircle className="h-5 w-5 text-ok" />
          Nothing is overdue.
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card bg-card shadow-soft">
          {items.map((i) => (
            <li key={i.key}>
              <Link href={i.href} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-line/30">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-warn-tint text-warn">
                  <i.icon className="h-4 w-4" strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{i.title}</span>
                  <span className="block truncate text-xs text-muted">{i.sub}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function AttendanceToday({ attendance, isAdmin }) {
  const [group, setGroup] = useState('field')
  const off = attendance.off
  const a = todayAttendance(attendance.rows, group)
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Attendance today</h2>
        {isAdmin ? (
          <div className="flex gap-1 rounded-btn bg-line/40 p-1">
            {ATTENDANCE_GROUPS.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => setGroup(g.key)}
                aria-pressed={group === g.key}
                className={`rounded-[10px] px-3 py-1 text-sm font-medium transition-colors ${group === g.key ? 'bg-card text-ink shadow-soft' : 'text-muted hover:text-ink'}`}
              >
                {g.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {off ? (
        <p className="rounded-card bg-card p-4 text-sm text-muted shadow-soft">{attendance.holidayName ? `Holiday — ${attendance.holidayName}.` : 'A day off for everyone.'}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Count icon={IconClock} tone="info" value={a.working} label="Working now" />
            <Count icon={IconHourglass} tone="warn" value={a.late} label="Came in late" />
            <Count icon={IconOkCircle} tone="ok" value={a.ended} label="Day ended" />
            <Count icon={IconWarn} tone="bad" value={a.notStarted.length} label="Not started yet" />
          </div>
          {a.notStarted.length ? (
            <div className="mt-3 rounded-card bg-card p-4 shadow-soft">
              <p className="mb-2 text-sm font-medium">Not started yet</p>
              <div className="flex flex-wrap gap-1.5">
                {a.notStarted.map((u) => (
                  <span key={u.id} className="rounded-full bg-bad-tint px-2.5 py-1 text-sm text-bad">
                    {u.name}
                  </span>
                ))}
              </div>
            </div>
          ) : a.total ? (
            <p className="mt-2 text-sm text-muted">Everyone has started their day.</p>
          ) : (
            <p className="mt-2 text-sm text-muted">Nobody in this group.</p>
          )}
          <Link href="/admin/attendance" className={`mt-3 inline-block text-sm font-medium text-fiber hover:underline ${isAdmin ? '' : 'hidden'}`}>
            Open attendance →
          </Link>
        </>
      )}
    </section>
  )
}

function WorkToday({ today }) {
  const lists = [
    {
      title: 'Power jobs started',
      icon: IconZap,
      rows: today.powerJobsStarted.map((j) => ({ id: j.id, main: j.buildingName, sub: `${j.createdBy.name} · ${istTime(j.beforeAt)}`, pill: j.status === 'DONE' ? ['ok', 'Done'] : ['warn', 'Open'] })),
    },
    {
      title: 'Power jobs finished',
      icon: IconOkCircle,
      rows: today.powerJobsFinished.map((j) => ({
        id: j.id,
        main: j.buildingName,
        sub: `${j.createdBy.name} · ${istTime(j.afterAt)} · customers ${j.beforeCustomers} → ${j.afterCustomers}`,
      })),
    },
    {
      title: 'Fibre cuts reported',
      icon: IconScissors,
      rows: today.cutsReported.map((c) => ({ id: c.id, main: c.routeName, sub: `${c.createdBy.name} · ${istTime(c.reportedAt)} · ${c.coreCount} cores`, pill: c.status === 'REPORTED' ? ['warn', 'To approve'] : null })),
    },
  ]
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">Field work today</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        {lists.map((l) => (
          <Panel
            key={l.title}
            title={
              <span className="flex items-center gap-2">
                <l.icon className="h-4 w-4 text-muted" />
                {l.title}
                <span className="font-normal text-muted">· {l.rows.length}</span>
              </span>
            }
          >
            {l.rows.length === 0 ? (
              <p className="text-sm text-muted">None yet today.</p>
            ) : (
              <ul className="space-y-2.5">
                {l.rows.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{r.main}</span>
                      <span className="block truncate text-xs text-muted">{r.sub}</span>
                    </span>
                    {r.pill ? <StatusPill tone={r.pill[0]}>{r.pill[1]}</StatusPill> : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ))}
      </div>
    </section>
  )
}

export default function TodayPage() {
  const role = useAuthStore((s) => s.user?.role)
  const isAdmin = role === 'ADMIN'
  const { data, attendance, error, at, refresh } = useTodayData()
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Today"
        sub={`${longDate()} · ${isAdmin ? 'the whole field team' : 'your technicians'}`}
        action={
          <button type="button" onClick={refresh} className="inline-flex items-center gap-2 rounded-btn bg-card px-3 py-2 text-sm text-muted shadow-soft hover:text-ink">
            <IconRefresh className="h-4 w-4" />
            {at ? `Updated ${at.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : 'Loading…'}
          </button>
        }
      />
      {error ? <p className="mb-4 rounded-btn bg-bad-tint px-4 py-3 text-sm text-bad">{error}</p> : null}
      {!data || !attendance ? (
        <SkeletonRows rows={8} />
      ) : (
        <div className="space-y-8">
          {data.pending ? <Waiting pending={data.pending} /> : null}
          <Attention attention={data.attention} />
          <AttendanceToday attendance={attendance} isAdmin={isAdmin} />
          <WorkToday today={data.today} />
          {!isAdmin ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <IconUsers className="h-4 w-4" /> Approvals are the admin’s; this page shows your team’s day.
            </p>
          ) : null}
        </div>
      )}
    </div>
  )
}
