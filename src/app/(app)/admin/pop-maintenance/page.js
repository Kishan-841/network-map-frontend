'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Input'
import { SearchInput } from '@/components/ui/SearchInput'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyBox, Facts, Panel, PhotoTile, SideDrawer, StatusPill, SummaryTile } from '@/components/field/FieldParts'
import { IconChevronLeft, IconChevronRight, IconHourglass, IconLayers, IconOkCircle, IconPen, IconServer, IconXCircle } from '@/components/ui/icons'
import { MAINTENANCE_ITEMS, MAINTENANCE_STATUS, PHOTOS_PER_SLOT, canDecide, slotPhotos } from '@/lib/pop-maintenance'
import { istMonth, shiftMonth } from '@/lib/attendance'
import { canAct } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

/**
 * POP maintenance for the admin (spec docs/superpowers/specs/2026-11-27-technicians-03-pop-maintenance-design.md):
 * a month of reports; open one to compare each item before / after and approve or reject.
 * A rejection is sorted out with the technician, then approved here. Photos go after 2 months.
 */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthTitle = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`
const TOTAL_PHOTOS = MAINTENANCE_ITEMS.length * 2
/** "3 Dec 10:59" — fits under a third-width tile on a phone. */
const shortWhen = (iso) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).replace(',', '') : null
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null)

const TONE = { DRAFT: 'muted', SUBMITTED: 'warn', APPROVED: 'ok', REJECTED: 'bad' }
const FILTERS = [
  { key: 'SUBMITTED', label: 'Waiting for you', icon: IconHourglass, tone: 'warn' },
  { key: 'APPROVED', label: 'Approved', icon: IconOkCircle, tone: 'ok' },
  { key: 'REJECTED', label: 'Rejected', icon: IconXCircle, tone: 'bad' },
  { key: 'DRAFT', label: 'Still being filled', icon: IconPen, tone: 'muted' },
  { key: '', label: 'All this month', icon: IconLayers, tone: 'info' },
]

function Pill({ status }) {
  const s = MAINTENANCE_STATUS[status]
  return s ? <StatusPill tone={TONE[status]}>{s.text}</StatusPill> : null
}

/** One phase of one item: up to 3 photos side by side (3 Dec 2026), or one empty tile. */
function PhasePhotos({ word, photos }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-xs">
        <span className="font-medium text-ink">{word}</span>
        <span className="tabular-nums text-muted">
          {photos.length}/{PHOTOS_PER_SLOT}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {photos.length ? (
          photos.map((p, i) => (
            <PhotoTile
              key={p.id}
              url={p.url}
              aspect="aspect-square"
              alt={`${word} photo ${i + 1}`}
              label={shortWhen(p.takenAt)}
              empty={p.deletedAt ? 'Deleted after 2 months' : 'Not taken'}
            />
          ))
        ) : (
          <PhotoTile url={null} aspect="aspect-square" empty="Not taken" />
        )}
      </div>
    </div>
  )
}

function Progress({ done }) {
  const pct = Math.round((done / TOTAL_PHOTOS) * 100)
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full rounded-full bg-fiber" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-muted">
        {done}/{TOTAL_PHOTOS}
      </span>
    </div>
  )
}

function ReportDrawer({ id, onClose, onChanged }) {
  const mayAct = canAct(useAuthStore((s) => s.user))
  const [r, setR] = useState(null)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  useEffect(() => {
    apiClient
      .get(`/pop-maintenance/${id}`)
      .then((res) => setR(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load the report')))
  }, [id])
  const decide = async (action) => {
    setError(null)
    if (action === 'reject' && !reason.trim()) return setError('Write why — the technician sees it.')
    setBusy(true)
    try {
      const res = await apiClient.post(`/pop-maintenance/${id}/${action}`, action === 'reject' ? { reason: reason.trim() } : undefined)
      setR(res.data.data)
      setRejecting(false)
      setReason('')
      onChanged()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save'))
    } finally {
      setBusy(false)
    }
  }
  // A view-only login (READ_ONLY) reads the report and decides nothing.
  const can = r && mayAct ? canDecide(r.status) : { approve: false, reject: false }
  const footer =
    r && (can.approve || can.reject) ? (
      <div className="space-y-3">
        {rejecting ? <Textarea id="pm-reason" label="Why is it rejected?" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus /> : null}
        {error ? <p className="text-sm text-bad">{error}</p> : null}
        <div className="flex flex-wrap justify-end gap-2">
          {can.reject && !rejecting ? (
            <Button variant="dangerGhost" onClick={() => setRejecting(true)}>
              Reject
            </Button>
          ) : null}
          {rejecting ? (
            <>
              <Button variant="ghost" onClick={() => setRejecting(false)}>
                Cancel
              </Button>
              <Button variant="danger" loading={busy} onClick={() => decide('reject')}>
                Reject report
              </Button>
            </>
          ) : null}
          {can.approve && !rejecting ? (
            <Button loading={busy} onClick={() => decide('approve')}>
              {r.status === 'REJECTED' ? 'Approve now' : 'Approve'}
            </Button>
          ) : null}
        </div>
      </div>
    ) : null

  return (
    <SideDrawer open onClose={onClose} title={r?.pop.name ?? 'POP maintenance'} subtitle={r ? monthTitle(r.month) : null} pill={r ? <Pill status={r.status} /> : null} footer={footer}>
      {!r ? (
        <p className="text-sm text-muted">{error ?? 'Loading…'}</p>
      ) : (
        <>
          {r.status === 'REJECTED' && r.rejectReason ? <div className="rounded-btn bg-bad-tint px-4 py-3 text-sm text-bad">Rejected: {r.rejectReason}</div> : null}
          <Panel>
            <Facts
              items={[
                { label: 'Done by', value: r.createdBy.name },
                { label: 'Rack size', value: r.rackSizeU != null ? `${r.rackSizeU} U` : 'Not entered' },
                { label: 'Submitted', value: when(r.submittedAt) ?? 'Not yet' },
                { label: 'Decided by', value: r.decidedBy?.name },
              ]}
            />
          </Panel>
          <div className="space-y-4">
            {MAINTENANCE_ITEMS.map(({ key, label }) => {
              return (
                <Panel key={key} title={label}>
                  <div className="space-y-4">
                    {['BEFORE', 'AFTER'].map((phase) => (
                      <PhasePhotos key={phase} word={phase === 'BEFORE' ? 'Before' : 'After'} photos={slotPhotos(r.photos, key, phase)} />
                    ))}
                  </div>
                </Panel>
              )
            })}
          </div>
        </>
      )}
    </SideDrawer>
  )
}

export default function PopMaintenancePage() {
  const [month, setMonth] = useState(istMonth())
  const [result, setResult] = useState(null)
  const [filter, setFilter] = useState('SUBMITTED')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [tick, setTick] = useState(0)
  const key = `${month}|${tick}`
  const rows = result?.key === key ? result.rows : null
  useEffect(() => {
    let alive = true
    apiClient
      .get('/pop-maintenance', { params: { month } })
      .then((res) => alive && setResult({ key, rows: res.data.data.rows }))
      .catch(() => alive && setResult({ key, rows: [] }))
    return () => {
      alive = false
    }
  }, [key, month])
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  const counts = useMemo(() => {
    const c = { '': rows?.length ?? 0 }
    for (const r of rows ?? []) c[r.status] = (c[r.status] ?? 0) + 1
    return c
  }, [rows])
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (rows ?? []).filter((r) => (!filter || r.status === filter) && (!t || r.pop.name.toLowerCase().includes(t) || r.createdBy.name.toLowerCase().includes(t)))
  }, [rows, filter, q])

  const columns = [
    { key: 'pop', header: 'POP', render: (r) => <p className="font-bold">{r.pop.name}</p> },
    { key: 'by', header: 'Done by', render: (r) => <span className="text-sm">{r.createdBy.name}</span> },
    { key: 'photos', header: 'Photos', render: (r) => <Progress done={r.slotsDone ?? r._count.photos} /> },
    { key: 'rack', header: 'Rack', render: (r) => <span className="tabular-nums text-sm">{r.rackSizeU != null ? `${r.rackSizeU} U` : '—'}</span> },
    { key: 'status', header: 'Status', render: (r) => <Pill status={r.status} /> },
  ]
  const card = (r) => (
    <button type="button" onClick={() => setOpen(r.id)} className="block w-full rounded-card bg-card p-4 text-left shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <p className="font-bold">{r.pop.name}</p>
        <Pill status={r.status} />
      </div>
      <p className="mt-1 text-sm text-muted">{r.createdBy.name}</p>
      <div className="mt-2">
        <Progress done={r.slotsDone ?? r._count.photos} />
      </div>
    </button>
  )

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="POP maintenance"
        sub="Each POP's monthly before and after photos. Photos are deleted after 2 months; the record stays."
        action={
          <div className="flex items-center gap-1 rounded-btn bg-card p-1 shadow-soft">
            <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="btn btn-ghost btn-sm btn-square" aria-label="Previous month">
              <IconChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-32 text-center text-sm font-bold">{monthTitle(month)}</span>
            <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= istMonth()} className="btn btn-ghost btn-sm btn-square" aria-label="Next month">
              <IconChevronRight className="h-4 w-4" />
            </button>
          </div>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {FILTERS.map((f) => (
          <SummaryTile key={f.key || 'all'} icon={f.icon} tone={f.tone} label={f.label} value={rows ? (counts[f.key] ?? 0) : null} active={filter === f.key} onClick={() => setFilter(f.key)} />
        ))}
      </div>
      <div className="mb-4 max-w-md">
        <SearchInput value={q} onChange={setQ} placeholder="Search POP or technician" />
      </div>
      <DataTable
        columns={columns}
        rows={shown}
        loading={!rows}
        onRowClick={(r) => setOpen(r.id)}
        renderCard={card}
        emptyState={
          <EmptyBox
            icon={IconServer}
            title={filter === 'SUBMITTED' ? 'Nothing waiting for you' : `No reports for ${monthTitle(month)}`}
            body={filter === 'SUBMITTED' ? 'Submitted reports from technicians appear here.' : 'Try another card, month or search.'}
          />
        }
      />
      {open ? <ReportDrawer id={open} onClose={() => setOpen(null)} onChanged={refresh} /> : null}
    </div>
  )
}
