'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Input'
import { SearchInput } from '@/components/ui/SearchInput'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyBox, Facts, Panel, PhotoTile, SideDrawer, StatusPill, SummaryTile } from '@/components/field/FieldParts'
import { IconHourglass, IconCamera, IconOkCircle, IconXCircle, IconScissors, IconLayers } from '@/components/ui/icons'
import { CUT_STATUS, cutActions, cutPhotos, fixedByInfo, matchCut } from '@/lib/fiber-cuts'
import { canAct } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

/**
 * Fibre cut reports for the admin (spec docs/superpowers/specs/2026-11-27-technicians-04-fibre-cuts-design.md):
 * the cards count and filter; a row opens the report — before / after side by side — and
 * approving lets the technician record the repair (after photo + new fibre). The repair never waits for you.
 */
const when = (iso) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

const FILTERS = [
  { key: 'REPORTED', label: 'Waiting for you', icon: IconHourglass, tone: 'warn' },
  { key: 'APPROVED', label: 'Waiting for the repair', icon: IconCamera, tone: 'info' },
  { key: 'CLOSED', label: 'Closed', icon: IconOkCircle, tone: 'ok' },
  { key: 'REJECTED', label: 'Rejected', icon: IconXCircle, tone: 'bad' },
  { key: '', label: 'All reports', icon: IconLayers, tone: 'muted' },
]

function Pill({ status }) {
  const s = CUT_STATUS[status]
  return s ? <StatusPill tone={s.tone}>{s.text}</StatusPill> : null
}

/** One phase's photos (up to 5 since 21 Dec 2026) as thumbnails — each opens full size — or one empty tile. */
function PhasePhotos({ word, urls, caption, empty }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-ink">
          {word}
          {urls.length > 1 ? <span className="ml-1 tabular-nums text-muted">({urls.length})</span> : null}
        </span>
        {caption ? <span className="truncate text-muted">{caption}</span> : null}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {urls.length ? (
          urls.map((url, i) => <PhotoTile key={url} url={url} aspect="aspect-square" alt={`${word} photo ${i + 1}`} />)
        ) : (
          <PhotoTile url={null} aspect="aspect-square" empty={empty} />
        )}
      </div>
    </div>
  )
}

function FixedBy({ info }) {
  return (
    <>
      {info.text}
      {info.phone ? (
        <>
          {', '}
          <a href={info.tel} className="text-fiber hover:underline">
            {info.phone}
          </a>
        </>
      ) : null}
    </>
  )
}

function CutDrawer({ id, onClose, onChanged }) {
  const mayAct = canAct(useAuthStore((s) => s.user))
  const [c, setC] = useState(null)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  useEffect(() => {
    apiClient
      .get(`/fibre-cuts/${id}`)
      .then((res) => setC(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load the report')))
  }, [id])

  const decide = async (action) => {
    setError(null)
    if (action === 'reject' && !reason.trim()) return setError('Write why — the technician sees it.')
    setBusy(true)
    try {
      const res = await apiClient.post(`/fibre-cuts/${id}/${action}`, action === 'reject' ? { reason: reason.trim() } : undefined)
      setC(res.data.data)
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
  const photos = c ? cutPhotos(c) : null
  const fixed = c ? fixedByInfo(c) : null
  const can = c && mayAct ? cutActions(c.status) : { approve: false, reject: false }
  const footer =
    c && (can.approve || can.reject) ? (
      <div className="space-y-3">
        {rejecting ? (
          <Textarea id="cut-reason" label="Why is it rejected?" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus />
        ) : null}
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
              {c.status === 'REJECTED' ? 'Approve now' : 'Approve'}
            </Button>
          ) : null}
        </div>
      </div>
    ) : null

  return (
    <SideDrawer
      open
      onClose={onClose}
      title={c?.routeName ?? 'Fibre cut'}
      subtitle={c ? `${c.zone.name}${c.operator ? `, ${c.operator.name}` : ''}` : null}
      pill={c ? <Pill status={c.status} /> : null}
      footer={footer}
    >
      {!c ? (
        <p className="text-sm text-muted">{error ?? 'Loading…'}</p>
      ) : (
        <>
          {c.status === 'REJECTED' && c.rejectReason ? (
            <div className="rounded-btn bg-bad-tint px-4 py-3 text-sm text-bad">Rejected: {c.rejectReason}</div>
          ) : null}
          <div className="space-y-4">
            <PhasePhotos word="Before" urls={photos.before} caption={when(c.reportedAt)} empty="Not taken yet" />
            <PhasePhotos word="After" urls={photos.after} caption={when(c.closedAt)} empty={c.status === 'APPROVED' ? 'Technician adds it next' : 'After approval'} />
            {c.fixedBy === 'VENDOR' ? (
              <PhasePhotos word="Vendor invoice" urls={c.vendorInvoiceUrl ? [c.vendorInvoiceUrl] : []} empty={c.status === 'APPROVED' ? 'Technician adds it next' : 'After approval'} />
            ) : null}
          </div>
          <Panel title="Details">
            <Facts
              items={[
                { label: 'Cores', value: `${c.coreCount} cores` },
                { label: 'On our map', value: c.fiber ? c.fiber.name : 'No — typed route' },
                { label: 'Reported by', value: c.createdBy.name },
                { label: 'Decided by', value: c.decidedBy?.name },
                { label: 'Cut fibre ID', value: c.cutFiberLabel },
                { label: fixed?.label ?? 'Fixed by', value: fixed ? <FixedBy info={fixed} /> : null, wide: true },
                { label: 'Vendor workers', value: fixed?.workers },
                { label: 'New fibre', value: c.repairFiberLabel ? `${c.repairFiberLabel} · ${c.repairCoreCount} cores` : null },
                { label: 'Cut notes', value: c.details, wide: true },
                { label: 'Repair notes', value: c.afterNote, wide: true },
              ]}
            />
          </Panel>
          <Panel title="Timeline">
            <ol className="space-y-2 text-sm">
              {[
                ['Reported', c.reportedAt],
                [c.status === 'REJECTED' ? 'Rejected' : 'Approved', c.decidedAt],
                ['Closed', c.closedAt],
              ]
                .filter(([, at]) => at)
                .map(([label, at]) => (
                  <li key={label} className="flex items-center gap-3">
                    <span className="h-2 w-2 rounded-full bg-fiber" aria-hidden />
                    <span className="w-24 text-muted">{label}</span>
                    <span className="font-medium">{when(at)}</span>
                  </li>
                ))}
            </ol>
          </Panel>
        </>
      )}
    </SideDrawer>
  )
}

export default function FibreCutsPage() {
  const [rows, setRows] = useState(null)
  const [filter, setFilter] = useState('REPORTED')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [error, setError] = useState(null)
  const load = useCallback(() => {
    apiClient
      .get('/fibre-cuts')
      .then((res) => setRows(res.data.data.rows))
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load fibre cuts')))
  }, [])
  useEffect(load, [load])

  const counts = useMemo(() => {
    const c = { '': rows?.length ?? 0 }
    for (const r of rows ?? []) c[r.status] = (c[r.status] ?? 0) + 1
    return c
  }, [rows])
  const shown = useMemo(() => (rows ?? []).filter((r) => (!filter || r.status === filter) && matchCut(r, q)), [rows, filter, q])

  const columns = [
    {
      key: 'route',
      header: 'Route',
      render: (c) => (
        <div className="min-w-0">
          <p className="truncate font-bold">{c.routeName}</p>
          <p className="text-xs text-muted">{c.fiber ? 'On our map' : 'Typed route'}</p>
        </div>
      ),
    },
    { key: 'zone', header: 'Zone', render: (c) => <span className="text-sm">{c.zone.name}</span> },
    { key: 'cores', header: 'Cores', render: (c) => <span className="tabular-nums">{c.coreCount}</span> },
    {
      key: 'by',
      header: 'Reported',
      render: (c) => (
        <div>
          <p className="text-sm">{c.createdBy.name}</p>
          <p className="text-xs text-muted">{day(c.createdAt)}</p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (c) => <Pill status={c.status} /> },
  ]
  const card = (c) => (
    <button type="button" onClick={() => setOpen(c.id)} className="block w-full rounded-card bg-card p-4 text-left shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <p className="font-bold">{c.routeName}</p>
        <Pill status={c.status} />
      </div>
      <p className="mt-1 text-sm text-muted">
        {c.zone.name}, {c.coreCount} cores
      </p>
      <p className="mt-2 text-xs text-faint">
        {c.createdBy.name}, {day(c.createdAt)}
      </p>
    </button>
  )

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Fibre cuts" sub="Approve a report so the technician can record the repair: after photo and the new fibre used. The repair doesn't wait for you." />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {FILTERS.map((f) => (
          <SummaryTile key={f.key || 'all'} icon={f.icon} tone={f.tone} label={f.label} value={rows ? (counts[f.key] ?? 0) : null} active={filter === f.key} onClick={() => setFilter(f.key)} />
        ))}
      </div>
      <div className="mb-4 max-w-md">
        <SearchInput value={q} onChange={setQ} placeholder="Search route, zone or technician" />
      </div>
      {error ? <p className="mb-3 text-sm text-bad">{error}</p> : null}
      <DataTable
        columns={columns}
        rows={shown}
        loading={!rows}
        onRowClick={(c) => setOpen(c.id)}
        renderCard={card}
        emptyState={
          <EmptyBox
            icon={IconScissors}
            title={filter === 'REPORTED' ? 'Nothing waiting for you' : 'No fibre cuts here'}
            body={filter === 'REPORTED' ? 'New reports from technicians appear here for approval.' : 'Try another card or clear the search.'}
          />
        }
      />
      {open ? <CutDrawer id={open} onClose={() => setOpen(null)} onChanged={load} /> : null}
    </div>
  )
}
