'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { SearchInput } from '@/components/ui/SearchInput'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyBox, Facts, Panel, PhotoTile, SideDrawer, SkeletonRows, StatusPill, SummaryTile } from '@/components/field/FieldParts'
import { IconChevronLeft, IconChevronRight, IconHourglass, IconLayers, IconOkCircle, IconUsers, IconZap, IconTeamPlan } from '@/components/ui/icons'
import { POWER_STATUS, gainText, matchJob, materialsText } from '@/lib/power-jobs'
import { istMonth, shiftMonth } from '@/lib/attendance'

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
  const footer = j ? (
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
          <Panel title="Materials">
            <Facts
              items={[
                { label: 'There before', value: materialsText(j.beforeMaterials, catalogue), wide: true },
                { label: 'Added', value: j.status === 'DONE' ? materialsText(j.afterMaterials, catalogue) : 'After part not added yet', wide: true },
              ]}
            />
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

function ReportTable({ title, rows, catalogue, first }) {
  return (
    <Panel title={title}>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Nothing this month.</p>
      ) : (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <th className="px-1 py-2 font-medium">{first}</th>
                <th className="px-1 py-2 text-right font-medium">Jobs</th>
                <th className="px-1 py-2 text-right font-medium">Done</th>
                <th className="px-1 py-2 text-right font-medium">Open</th>
                <th className="px-1 py-2 font-medium">Customers</th>
                <th className="px-1 py-2 font-medium">Materials added</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id ?? r.name} className="border-b border-line/60 last:border-0">
                  <td className="px-1 py-2.5 font-medium">{r.name}</td>
                  <td className="px-1 py-2.5 text-right tabular-nums">{r.jobs}</td>
                  <td className="px-1 py-2.5 text-right tabular-nums">{r.done}</td>
                  <td className={`px-1 py-2.5 text-right tabular-nums ${r.open ? 'text-warn' : ''}`}>{r.open}</td>
                  <td className="px-1 py-2.5">
                    <Customers before={r.customersBefore} after={r.done ? r.customersAfter : null} />
                  </td>
                  <td className="px-1 py-2.5 text-muted">{materialsText(r.materials, catalogue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

function ReportView({ month, catalogue }) {
  const [result, setResult] = useState(null)
  const report = result?.month === month ? result.data : null
  const error = result?.month === month ? result.error : null
  useEffect(() => {
    let alive = true
    apiClient
      .get('/power-jobs/report', { params: { month } })
      .then((res) => alive && setResult({ month, data: res.data.data }))
      .catch((err) => alive && setResult({ month, data: null, error: getApiErrorMessage(err, 'Could not load the report') }))
    return () => {
      alive = false
    }
  }, [month])

  if (error) return <p className="text-sm text-bad">{error}</p>
  if (!report) return <SkeletonRows rows={6} />
  const t = report.totals
  if (!t.jobs) return <EmptyBox icon={IconTeamPlan} title={`Nothing in ${monthTitle(month)}`} body="The report counts the jobs saved in this month." />
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Jobs', t.jobs, IconLayers, 'info'],
          ['Done', t.done, IconOkCircle, 'ok'],
          ['Open', t.open, IconHourglass, 'warn'],
          ['Customers (done jobs)', `${t.customersBefore} → ${t.customersAfter}`, IconUsers, 'ok'],
        ].map(([label, value, Icon, tone]) => (
          <div key={label} className="flex items-center gap-3 rounded-card bg-card p-4 shadow-soft">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tone === 'ok' ? 'bg-ok-tint text-ok' : tone === 'warn' ? 'bg-warn-tint text-warn' : 'bg-fiber-tint text-fiber'}`}>
              <Icon className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <span className="min-w-0">
              <span className="block text-2xl font-bold tabular-nums leading-tight tracking-tight">{value}</span>
              <span className="block truncate text-sm text-muted">{label}</span>
            </span>
          </div>
        ))}
      </div>
      <Panel title="Materials added this month">
        {Object.keys(t.materials).length === 0 ? (
          <p className="text-sm text-muted">None yet — counted from finished jobs.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {Object.entries(t.materials)
              .sort((a, b) => b[1] - a[1])
              .map(([key, qty]) => (
                <span key={key} className="inline-flex items-center gap-2 rounded-full bg-line/50 px-3 py-1.5 text-sm">
                  <span className="font-bold tabular-nums">{qty}</span>
                  {catalogue?.find((m) => m.key === key)?.label ?? key}
                </span>
              ))}
          </div>
        )}
      </Panel>
      <ReportTable title="By person" first="Person" rows={report.byPerson} catalogue={catalogue} />
      <ReportTable title="By zone" first="Zone" rows={report.byZone} catalogue={catalogue} />
      <ReportTable title="By operator" first="Operator" rows={report.byOperator} catalogue={catalogue} />
    </div>
  )
}

export default function PowerJobsPage() {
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
      <nav aria-label="Power jobs views" className="mb-5 flex gap-1 border-b border-line">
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
      {tab === 'jobs' ? <JobsView month={month} catalogue={catalogue} /> : <ReportView month={month} catalogue={catalogue} />}
    </div>
  )
}
