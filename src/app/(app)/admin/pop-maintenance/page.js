'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { MAINTENANCE_ITEMS, MAINTENANCE_STATUS, canDecide } from '@/lib/pop-maintenance'
import { istMonth, istTime, mapsLink } from '@/lib/attendance'

/**
 * POP maintenance for the admin (spec docs/superpowers/specs/2026-11-27-technicians-03-pop-maintenance-design.md):
 * every report, filtered by month and status; open one to compare before / after and
 * approve or reject (a rejected report can be approved later, once sorted out offline).
 */
function StatusChip({ status }) {
  const s = MAINTENANCE_STATUS[status]
  return s ? <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${s.chip}`}>{s.text}</span> : null
}

function Photo({ photo, label }) {
  if (!photo) return <div className="flex aspect-square items-center justify-center rounded-btn bg-line/40 text-xs text-faint">None</div>
  if (!photo.url) return <div className="flex aspect-square items-center justify-center rounded-btn bg-line/40 text-xs text-faint">Deleted (2 months)</div>
  const place = mapsLink(photo.latitude, photo.longitude)
  return (
    <div className="space-y-1">
      <a href={photo.url} target="_blank" rel="noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link */}
        <img src={photo.url} alt={label} className="aspect-square w-full rounded-btn object-cover" />
      </a>
      <p className="text-xs text-muted">
        {new Date(photo.takenAt).toLocaleDateString('en-IN')} {istTime(photo.takenAt)}
        {place ? (
          <>
            {' · '}
            <a href={place} target="_blank" rel="noreferrer" className="text-primary underline">
              Map
            </a>
          </>
        ) : null}
      </p>
    </div>
  )
}

function Detail({ id, onChanged }) {
  const [r, setR] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const load = useCallback(() => {
    apiClient
      .get(`/pop-maintenance/${id}`)
      .then((res) => setR(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load the report')))
  }, [id])
  useEffect(load, [load])

  const decide = async (action) => {
    setError(null)
    if (action === 'reject' && !reason.trim()) return setError('Write why it is rejected.')
    setBusy(true)
    try {
      const res = await apiClient.post(`/pop-maintenance/${id}/${action}`, action === 'reject' ? { reason: reason.trim() } : undefined)
      setR(res.data.data)
      setReason('')
      onChanged()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save'))
    } finally {
      setBusy(false)
    }
  }

  if (!r) return <p className="text-sm text-muted">{error ?? 'Loading…'}</p>
  const can = canDecide(r.status)
  const photo = (item, phase) => r.photos.find((p) => p.item === item && p.phase === phase)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{r.pop.name}</h2>
          <p className="text-sm text-muted">
            {r.month} · by {r.createdBy.name} · rack size {r.rackSizeU != null ? `${r.rackSizeU} U` : '—'}
          </p>
        </div>
        <StatusChip status={r.status} />
      </div>
      {r.rejectReason && r.status === 'REJECTED' ? <p className="text-sm text-bad">Rejected: {r.rejectReason}</p> : null}
      {r.decidedBy ? <p className="text-xs text-muted">Decided by {r.decidedBy.name}</p> : null}
      <div className="space-y-3">
        {MAINTENANCE_ITEMS.map(({ key, label }) => (
          <div key={key} className="grid grid-cols-[8rem_1fr_1fr] items-start gap-3">
            <p className="pt-2 text-sm font-medium">{label}</p>
            <div>
              <p className="mb-1 text-xs text-muted">Before</p>
              <Photo photo={photo(key, 'BEFORE')} label={`${label} before`} />
            </div>
            <div>
              <p className="mb-1 text-xs text-muted">After</p>
              <Photo photo={photo(key, 'AFTER')} label={`${label} after`} />
            </div>
          </div>
        ))}
      </div>
      {can.approve || can.reject ? (
        <div className="space-y-2 border-t border-line pt-3">
          {can.reject ? <Input id="pm-reason" label="Reason (to reject)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /> : null}
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <div className="flex gap-2">
            {can.approve ? (
              <Button loading={busy} onClick={() => decide('approve')}>
                Approve
              </Button>
            ) : null}
            {can.reject ? (
              <Button variant="dangerGhost" loading={busy} onClick={() => decide('reject')}>
                Reject
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default function PopMaintenancePage() {
  const [month, setMonth] = useState(istMonth())
  const [status, setStatus] = useState('SUBMITTED')
  const [result, setResult] = useState(null)
  const [open, setOpen] = useState(null)
  const [tick, setTick] = useState(0)
  const key = `${month}|${status}|${tick}`
  const rows = result?.key === key ? result.rows : null
  useEffect(() => {
    let alive = true
    apiClient
      .get('/pop-maintenance', { params: { ...(month && { month }), ...(status && { status }) } })
      .then((res) => alive && setResult({ key, rows: res.data.data.rows }))
      .catch(() => alive && setResult({ key, rows: [] }))
    return () => {
      alive = false
    }
  }, [key, month, status])

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="POP maintenance" sub="Monthly before / after photos from technicians · photos are deleted after 2 months" />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Input id="pm-month" type="month" label="Month" value={month} onChange={(e) => setMonth(e.target.value)} />
        <Select id="pm-status" label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          {Object.entries(MAINTENANCE_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.text}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="rounded-card bg-card shadow-soft">
          {!rows ? (
            <p className="p-4 text-sm text-muted">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="p-4 text-sm text-muted">No reports.</p>
          ) : (
            <ul className="divide-y divide-line/60">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setOpen(r.id)} className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-line/30 ${open === r.id ? 'bg-line/40' : ''}`}>
                    <span>
                      <span className="block font-bold">{r.pop.name}</span>
                      <span className="text-xs text-muted">
                        {r.month} · {r.createdBy.name} · {r._count.photos} photo(s)
                      </span>
                    </span>
                    <StatusChip status={r.status} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-card bg-card p-4 shadow-soft">
          {open ? <Detail key={open} id={open} onChanged={() => setTick((t) => t + 1)} /> : <p className="text-sm text-muted">Choose a report.</p>}
        </div>
      </div>
    </div>
  )
}
