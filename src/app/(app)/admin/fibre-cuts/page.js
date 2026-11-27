'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { CUT_STATUS, cutActions } from '@/lib/fiber-cuts'

/**
 * Fibre cut reports for the admin (spec docs/superpowers/specs/2026-11-27-technicians-04-fibre-cuts-design.md):
 * approve the before photo + details so the technician can add the after photo; reject with
 * a reason (it can be approved later).
 */
function Chip({ status }) {
  const s = CUT_STATUS[status]
  return s ? <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${s.chip}`}>{s.text}</span> : null
}

function Shot({ url, label }) {
  return url ? (
    <a href={url} target="_blank" rel="noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link */}
      <img src={url} alt={label} className="aspect-square w-full rounded-btn object-cover" />
    </a>
  ) : (
    <div className="flex aspect-square items-center justify-center rounded-btn bg-line/40 text-xs text-faint">None yet</div>
  )
}

function Detail({ id, onChanged }) {
  const [c, setC] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const load = useCallback(() => {
    apiClient
      .get(`/fibre-cuts/${id}`)
      .then((res) => setC(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load the report')))
  }, [id])
  useEffect(load, [load])
  const decide = async (action) => {
    setError(null)
    if (action === 'reject' && !reason.trim()) return setError('Write why it is rejected.')
    setBusy(true)
    try {
      const res = await apiClient.post(`/fibre-cuts/${id}/${action}`, action === 'reject' ? { reason: reason.trim() } : undefined)
      setC(res.data.data)
      setReason('')
      onChanged()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save'))
    } finally {
      setBusy(false)
    }
  }
  if (!c) return <p className="text-sm text-muted">{error ?? 'Loading…'}</p>
  const can = cutActions(c.status)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{c.routeName}</h2>
          <p className="text-sm text-muted">
            {c.zone.name}
            {c.operator ? ` · ${c.operator.name}` : ''} · {c.coreCount} cores{c.fiber ? ` · on ${c.fiber.name}` : ' · route not on the map'}
          </p>
          <p className="text-xs text-muted">
            Reported by {c.createdBy.name}
            {c.reportedAt ? ` on ${new Date(c.reportedAt).toLocaleString('en-IN')}` : ''}
            {c.decidedBy ? ` · decided by ${c.decidedBy.name}` : ''}
          </p>
        </div>
        <Chip status={c.status} />
      </div>
      {c.details ? <p className="text-sm">{c.details}</p> : null}
      {c.status === 'REJECTED' && c.rejectReason ? <p className="text-sm text-bad">Rejected: {c.rejectReason}</p> : null}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="mb-1 text-xs text-muted">Before</p>
          <Shot url={c.beforePhotoUrl} label="Before" />
        </div>
        <div>
          <p className="mb-1 text-xs text-muted">After</p>
          <Shot url={c.afterPhotoUrl} label="After" />
          {c.afterNote ? <p className="mt-1 text-sm">{c.afterNote}</p> : null}
        </div>
      </div>
      {can.approve || can.reject ? (
        <div className="space-y-2 border-t border-line pt-3">
          {can.reject ? <Input id="fc-reason" label="Reason (to reject)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /> : null}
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

export default function FibreCutsPage() {
  const [status, setStatus] = useState('REPORTED')
  const [result, setResult] = useState(null)
  const [open, setOpen] = useState(null)
  const [tick, setTick] = useState(0)
  const key = `${status}|${tick}`
  const rows = result?.key === key ? result.rows : null
  useEffect(() => {
    let alive = true
    apiClient
      .get('/fibre-cuts', { params: status ? { status } : {} })
      .then((res) => alive && setResult({ key, rows: res.data.data.rows }))
      .catch(() => alive && setResult({ key, rows: [] }))
    return () => {
      alive = false
    }
  }, [key, status])
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Fibre cuts" sub="Before photo + details → your approval → after photo · the repair never waits" />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Select id="fc-status" label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          {Object.entries(CUT_STATUS).map(([k, v]) => (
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
              {rows.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setOpen(c.id)} className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-line/30 ${open === c.id ? 'bg-line/40' : ''}`}>
                    <span>
                      <span className="block font-bold">{c.routeName}</span>
                      <span className="text-xs text-muted">
                        {c.zone.name} · {c.coreCount} cores · {c.createdBy.name} · {new Date(c.createdAt).toLocaleDateString('en-IN')}
                      </span>
                    </span>
                    <Chip status={c.status} />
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
