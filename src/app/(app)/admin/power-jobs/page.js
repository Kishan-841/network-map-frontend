'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { SearchInput } from '@/components/ui/SearchInput'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyBox, Facts, Panel, PhotoTile, SideDrawer, SkeletonRows, StatusPill, SummaryTile, TONES } from '@/components/field/FieldParts'
import { IconBuildings, IconChevronLeft, IconChevronRight, IconHourglass, IconLayers, IconOkCircle, IconUsers, IconZap, IconTeamPlan } from '@/components/ui/icons'
import { POWER_STATUS, gainText, groupMaterials, matchJob, materialsText } from '@/lib/power-jobs'
import { istMonth, shiftMonth } from '@/lib/attendance'
import { canAct } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

/**
 * Power jobs for the admin (spec docs/superpowers/specs/2026-11-28-technicians-06-power-jobs-design.md):
 * each job is a building's setup before and after a technician's work — photo, materials,
 * customers. A pure record (no approval); the admin can delete a wrong one. Report tab: the
 * month per person, zone and operator.
 */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthTitle = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null)
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

const FILTERS = [
  { key: '', label: 'All this month', icon: IconLayers, tone: 'info' },
  { key: 'OPEN', label: 'Open — after part to add', icon: IconHourglass, tone: 'warn' },
  { key: 'DONE', label: 'Done', icon: IconOkCircle, tone: 'ok' },
]
const TABS = [
  { key: 'jobs', label: 'Jobs', icon: IconZap },
  { key: 'report', label: 'Monthly report', icon: IconTeamPlan },
]

function Pill({ status }) {
  const s = POWER_STATUS[status]
  return s ? <StatusPill tone={s.tone}>{s.text}</StatusPill> : null
}

function Customers({ before, after }) {
  const gain = gainText(before, after)
  return (
    <span className="whitespace-nowrap text-sm tabular-nums">
      {before} → {after ?? '…'}
      {gain && gain !== '±0' ? <span className={`ml-1.5 text-xs font-medium ${gain.startsWith('+') ? 'text-ok' : 'text-bad'}`}>{gain}</span> : null}
    </span>
  )
}

function MonthSwitch({ month, setMonth }) {
  return (
    <div className="flex items-center gap-1 rounded-btn bg-card p-1 shadow-soft">
      <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="btn btn-ghost btn-sm btn-square" aria-label="Previous month">
        <IconChevronLeft className="h-4 w-4" />
      </button>
      <span className="min-w-32 text-center text-sm font-bold">{monthTitle(month)}</span>
      <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= istMonth()} className="btn btn-ghost btn-sm btn-square" aria-label="Next month">
        <IconChevronRight className="h-4 w-4" />
      </button>
    </div>
  )
}

function JobDrawer({ id, catalogue, onClose, onChanged }) {
  // A view-only login (READ_ONLY) reads the job and deletes nothing.
  const mayAct = canAct(useAuthStore((s) => s.user))
  const [j, setJ] = useState(null)
  const [error, setError] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    apiClient
      .get(`/power-jobs/${id}`)
      .then((res) => setJ(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load the job')))
  }, [id])
  const remove = async () => {
    setBusy(true)
    setError(null)
    try {
      await apiClient.delete(`/power-jobs/${id}`)
      onChanged()
      onClose()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not delete'))
      setBusy(false)
    }
  }
  const footer = j && mayAct ? (
    <div className="space-y-3">
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {confirming ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto text-sm text-muted">Delete this job and its photos? This can&apos;t be undone.</p>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            Keep it
          </Button>
          <Button variant="danger" loading={busy} onClick={remove}>
            Delete job
          </Button>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button variant="dangerGhost" onClick={() => setConfirming(true)}>
            Delete
          </Button>
        </div>
      )}
    </div>
  ) : null

  return (
    <SideDrawer open onClose={onClose} title={j?.buildingName ?? 'Power job'} subtitle={j ? `${j.zone.name}${j.operator ? `, ${j.operator.name}` : ''}` : null} pill={j ? <Pill status={j.status} /> : null} footer={footer}>
      {!j ? (
        <p className="text-sm text-muted">{error ?? 'Loading…'}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <PhotoTile url={j.beforePhotoUrl} label="Before" caption={when(j.beforeAt)} />
            <PhotoTile url={j.afterPhotoUrl} label="After" caption={when(j.afterAt)} empty="Technician adds it next" />
          </div>
          <Panel title="Customers">
            <div className="flex items-baseline gap-3">
              <p className="text-2xl font-bold tabular-nums">
                {j.beforeCustomers} → {j.afterCustomers ?? '…'}
              </p>
              {gainText(j.beforeCustomers, j.afterCustomers) ? <span className="text-sm text-muted">{gainText(j.beforeCustomers, j.afterCustomers)} customers</span> : null}
            </div>
          </Panel>
          <Panel title="Materials there before">
            <MaterialGroups materials={j.beforeMaterials} catalogue={catalogue} empty="None" />
          </Panel>
          <Panel title="Materials added">
            <MaterialGroups materials={j.afterMaterials} catalogue={catalogue} empty={j.status === 'DONE' ? 'None' : 'After part not added yet'} />
          </Panel>
          <Panel title="Details">
            <Facts
              items={[
                { label: 'Done by', value: j.createdBy.name },
                { label: 'Building', value: j.buildingId ? j.buildingName : `${j.buildingName} (deleted)` },
                { label: 'Started', value: when(j.beforeAt) },
                { label: 'Finished', value: when(j.afterAt) ?? 'Not yet' },
              ]}
            />
          </Panel>
        </>
      )}
    </SideDrawer>
  )
}

function JobsView({ month, catalogue }) {
  const [result, setResult] = useState(null)
  const [filter, setFilter] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [tick, setTick] = useState(0)
  const key = `${month}|${tick}`
  const rows = result?.key === key ? result.rows : null
  useEffect(() => {
    let alive = true
    apiClient
      .get('/power-jobs', { params: { month } })
      .then((res) => alive && setResult({ key, rows: res.data.data.rows }))
      .catch(() => alive && setResult({ key, rows: [] }))
    return () => {
      alive = false
    }
  }, [key, month])
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  const counts = useMemo(() => {
    const c = { '': rows?.length ?? 0, gained: 0 }
    for (const r of rows ?? []) {
      c[r.status] = (c[r.status] ?? 0) + 1
      if (r.afterCustomers != null) c.gained += r.afterCustomers - r.beforeCustomers
    }
    return c
  }, [rows])
  const shown = useMemo(() => (rows ?? []).filter((r) => (!filter || r.status === filter) && matchJob(r, q)), [rows, filter, q])

  const columns = [
    {
      key: 'building',
      header: 'Building',
      render: (j) => (
        <div className="min-w-0">
          <p className="truncate font-bold">{j.buildingName}</p>
          <p className="text-xs text-muted">
            {j.zone.name}
            {j.operator ? `, ${j.operator.name}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'by',
      header: 'Done by',
      render: (j) => (
        <div>
          <p className="text-sm">{j.createdBy.name}</p>
          <p className="text-xs text-muted">{day(j.beforeAt)}</p>
        </div>
      ),
    },
    { key: 'customers', header: 'Customers', render: (j) => <Customers before={j.beforeCustomers} after={j.afterCustomers} /> },
    {
      key: 'added',
      header: 'Materials added',
      render: (j) => <span className="line-clamp-2 max-w-xs text-sm text-muted">{j.status === 'DONE' ? materialsText(j.afterMaterials, catalogue) : '—'}</span>,
    },
    { key: 'status', header: 'Status', render: (j) => <Pill status={j.status} /> },
  ]
  const card = (j) => (
    <button type="button" onClick={() => setOpen(j.id)} className="block w-full rounded-card bg-card p-4 text-left shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <p className="font-bold">{j.buildingName}</p>
        <Pill status={j.status} />
      </div>
      <p className="mt-1 text-sm text-muted">
        {j.zone.name} · {j.createdBy.name}, {day(j.beforeAt)}
      </p>
      <p className="mt-2 text-sm">
        Customers <Customers before={j.beforeCustomers} after={j.afterCustomers} />
      </p>
    </button>
  )

  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {FILTERS.map((f) => (
          <SummaryTile key={f.key || 'all'} icon={f.icon} tone={f.tone} label={f.label} value={rows ? (counts[f.key] ?? 0) : null} active={filter === f.key} onClick={() => setFilter(f.key)} />
        ))}
        <div className="flex items-center gap-3 rounded-card bg-card p-4 shadow-soft">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ok-tint text-ok">
            <IconUsers className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <span className="min-w-0">
            <span className="block text-2xl font-bold tabular-nums leading-tight tracking-tight">{rows ? gainText(0, counts.gained) : '—'}</span>
            <span className="block truncate text-sm text-muted">Customers, finished jobs</span>
          </span>
        </div>
      </div>
      <div className="mb-4 max-w-md">
        <SearchInput value={q} onChange={setQ} placeholder="Search building, zone, operator or technician" />
      </div>
      <DataTable
        columns={columns}
        rows={shown}
        loading={!rows}
        onRowClick={(j) => setOpen(j.id)}
        renderCard={card}
        emptyState={<EmptyBox icon={IconZap} title={`No power jobs in ${monthTitle(month)}`} body={filter || q ? 'Try another card or clear the search.' : 'Jobs technicians save in the app appear here.'} />}
      />
      {open ? <JobDrawer id={open} catalogue={catalogue} onClose={() => setOpen(null)} onChanged={refresh} /> : null}
    </>
  )
}

function Tile({ icon: Icon, tone, value, label, sub }) {
  return (
    <div className="flex items-center gap-3 rounded-card bg-card p-4 shadow-soft">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${TONES[tone].tint}`}>
        <Icon className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-bold tabular-nums leading-tight tracking-tight">{value}</span>
        <span className="block truncate text-sm text-muted">{label}</span>
        {sub ? <span className="block truncate text-xs text-faint">{sub}</span> : null}
      </span>
    </div>
  )
}

/** Materials grouped by type: a muted type name, then "name ×qty" chips. */
function MaterialGroups({ materials, catalogue, empty = 'Nothing added yet', columns }) {
  const groups = groupMaterials(materials, catalogue)
  if (!groups.length) return <p className="text-sm text-muted">{empty}</p>
  return (
    <div className={columns ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-5' : 'space-y-2'}>
      {groups.map((g) => (
        <div key={g.group} className={columns ? 'min-w-0' : 'flex flex-wrap items-baseline gap-x-3 gap-y-1.5'}>
          <p className={`text-xs font-medium uppercase tracking-wide text-muted ${columns ? 'mb-2' : 'w-20 shrink-0'}`}>{g.title}</p>
          <div className={columns ? 'space-y-1.5' : 'flex flex-wrap gap-1.5'}>
            {g.items.map((it) => (
              <span key={it.key} className={`items-center gap-2 rounded-full bg-line/50 px-2.5 py-1 text-sm ${columns ? 'flex w-fit' : 'inline-flex'}`}>
                {it.label}
                <span className="font-bold tabular-nums">×{it.qty}</span>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** One building's month: customers, materials added, who worked, and each job (opens the drawer). */
function BuildingCard({ b, catalogue, onOpen }) {
  const gain = gainText(b.customersBefore, b.customersAfter)
  return (
    <article className="flex flex-col gap-4 rounded-card bg-card p-5 shadow-soft">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-bold">{b.name}</h3>
          <p className="truncate text-sm text-muted">
            {b.zone?.name ?? '—'}
            {b.operator ? ` · ${b.operator.name}` : ''}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xl font-bold tabular-nums">
            {b.customersBefore} → {b.customersAfter ?? '…'}
          </p>
          <p className="text-xs text-muted">
            customers{gain && gain !== '±0' ? <span className={`ml-1.5 font-medium ${gain.startsWith('+') ? 'text-ok' : 'text-bad'}`}>{gain}</span> : null}
          </p>
        </div>
      </header>
      <div className="border-t border-line pt-4">
        <p className="mb-2 text-sm font-medium">Materials added</p>
        <MaterialGroups materials={b.materials} catalogue={catalogue} empty={b.done ? 'None' : 'Added when the job is finished'} />
      </div>
      <footer className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <span className="mr-auto text-sm text-muted">{b.people.join(', ')}</span>
        {b.jobList.map((j) => (
          <button
            key={j.id}
            type="button"
            onClick={() => onOpen(j.id)}
            className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-medium transition-colors hover:border-fiber hover:text-fiber"
            title="Open this job"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${TONES[POWER_STATUS[j.status]?.tone ?? 'muted'].dot}`} aria-hidden />
            {day(j.at)}
            {j.status === 'OPEN' ? ' · open' : ''}
          </button>
        ))}
      </footer>
    </article>
  )
}

const SUMMARY_TABS = [
  { key: 'byPerson', label: 'Person' },
  { key: 'byZone', label: 'Zone' },
  { key: 'byOperator', label: 'Operator' },
]

function Summary({ report }) {
  const [by, setBy] = useState('byPerson')
  const rows = report[by] ?? []
  return (
    <Panel
      title="Summary"
      action={
        <div className="flex gap-1 rounded-btn bg-line/40 p-1">
          {SUMMARY_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setBy(t.key)}
              aria-pressed={by === t.key}
              className={`rounded-[10px] px-3 py-1 text-sm font-medium transition-colors ${by === t.key ? 'bg-card text-ink shadow-soft' : 'text-muted hover:text-ink'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      }
    >
      <div className="-mx-1 overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <th className="px-1 py-2 font-medium">{SUMMARY_TABS.find((t) => t.key === by).label}</th>
              <th className="px-1 py-2 text-right font-medium">Jobs</th>
              <th className="px-1 py-2 text-right font-medium">Done</th>
              <th className="px-1 py-2 text-right font-medium">Open</th>
              <th className="px-1 py-2 text-right font-medium">Customers</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id ?? r.name} className="border-b border-line/60 last:border-0">
                <td className="px-1 py-2.5 font-medium">{r.name}</td>
                <td className="px-1 py-2.5 text-right tabular-nums">{r.jobs}</td>
                <td className="px-1 py-2.5 text-right tabular-nums">{r.done}</td>
                <td className={`px-1 py-2.5 text-right tabular-nums ${r.open ? 'text-warn' : ''}`}>{r.open}</td>
                <td className="px-1 py-2.5 text-right">
                  <Customers before={r.customersBefore} after={r.done ? r.customersAfter : null} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function ReportView({ month, catalogue }) {
  const [result, setResult] = useState(null)
  const [tick, setTick] = useState(0)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const key = `${month}|${tick}`
  const report = result?.key === key ? result.data : null
  const error = result?.key === key ? result.error : null
  useEffect(() => {
    let alive = true
    apiClient
      .get('/power-jobs/report', { params: { month } })
      .then((res) => alive && setResult({ key, data: res.data.data }))
      .catch((err) => alive && setResult({ key, data: null, error: getApiErrorMessage(err, 'Could not load the report') }))
    return () => {
      alive = false
    }
  }, [key, month])
  const buildings = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (report?.byBuilding ?? []).filter((b) => !t || [b.name, b.zone?.name, b.operator?.name, ...b.people].some((v) => v && v.toLowerCase().includes(t)))
  }, [report, q])

  if (error) return <p className="text-sm text-bad">{error}</p>
  if (!report) return <SkeletonRows rows={6} />
  const t = report.totals
  if (!t.jobs) return <EmptyBox icon={IconTeamPlan} title={`Nothing in ${monthTitle(month)}`} body="The report counts the jobs saved in this month." />
  const gained = gainText(t.customersBefore, t.customersAfter)
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={IconBuildings} tone="info" value={report.byBuilding.length} label="Buildings worked on" />
        <Tile icon={IconOkCircle} tone="ok" value={t.done} label="Jobs finished" sub={`of ${t.jobs}`} />
        <Tile icon={IconHourglass} tone="warn" value={t.open} label="Still open" sub="after part to add" />
        <Tile icon={IconUsers} tone="ok" value={gained || '—'} label="Customers gained" sub={`${t.customersBefore} → ${t.customersAfter} in finished jobs`} />
      </div>
      <Panel title="Materials added this month">
        <MaterialGroups materials={t.materials} catalogue={catalogue} empty="None yet — counted from finished jobs." columns />
      </Panel>
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Buildings</h2>
            <p className="text-sm text-muted">What was done in each building this month. Click a date to open that job.</p>
          </div>
          <div className="w-full max-w-xs">
            <SearchInput value={q} onChange={setQ} placeholder="Search building, zone, person" />
          </div>
        </div>
        {buildings.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {buildings.map((b) => (
              <BuildingCard key={b.id ?? b.name} b={b} catalogue={catalogue} onOpen={setOpen} />
            ))}
          </div>
        ) : (
          <EmptyBox icon={IconBuildings} title="No building matches" body="Clear the search to see them all." />
        )}
      </section>
      <Summary report={report} />
      {open ? <JobDrawer id={open} catalogue={catalogue} onClose={() => setOpen(null)} onChanged={() => setTick((n) => n + 1)} /> : null}
    </div>
  )
}

export default function PowerJobsPage() {
  // The monthly report is not open to a view-only login (READ_ONLY): the API refuses it, so it gets Jobs only.
  const tabs = canAct(useAuthStore((s) => s.user)) ? TABS : TABS.filter((t) => t.key !== 'report')
  const [tab, setTab] = useState('jobs')
  const [month, setMonth] = useState(istMonth())
  const [catalogue, setCatalogue] = useState(null)
  useEffect(() => {
    apiClient
      .get('/power-jobs/materials')
      .then((res) => setCatalogue(res.data.data))
      .catch(() => setCatalogue([]))
  }, [])

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Power jobs" sub="A building's setup before and after a technician's work: photo, materials and customers. A record — no approval needed." action={<MonthSwitch month={month} setMonth={setMonth} />} />
      {tabs.length > 1 ? (
        <nav aria-label="Power jobs views" className="mb-5 flex gap-1 border-b border-line">
          {tabs.map((t) => (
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
      ) : null}
      {tab === 'jobs' ? <JobsView month={month} catalogue={catalogue} /> : <ReportView month={month} catalogue={catalogue} />}
    </div>
  )
}
