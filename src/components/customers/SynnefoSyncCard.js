'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { Button } from '@/components/ui/Button'
import { IconRefresh } from '@/components/ui/icons'
import { syncRunSummary } from '@/lib/customer-sync'

const POLL_MS = 10_000

/** The latest run; a finished one with its report (the list leaves reports out). */
async function latestRun() {
  const res = await apiClient.get('/customer-sync/runs', { params: { limit: 1 } })
  const latest = res.data.data.runs[0] ?? null
  if (latest?.status !== 'DONE') return latest
  return (await apiClient.get(`/customer-sync/runs/${latest.id}`)).data.data
}

/**
 * ADMIN: the last whole-Synnefo customer pull and "Fetch now" (spec 2026-12-03-synnefo-all-customers). It also runs
 * nightly at 03:00 IST. Polls while a run is queued or running; `onFinished` reloads the list when one ends.
 */
export function SynnefoSyncCard({ onFinished }) {
  const [run, setRun] = useState(undefined) // undefined = loading, null = never ran
  const [hidden, setHidden] = useState(false) // Synnefo not configured on this server
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState(null)
  const wasOpen = useRef(false)

  // Fetch only; state is set in the promise callbacks (react-hooks/set-state-in-effect).
  const load = useCallback(() => {
    let alive = true
    latestRun()
      .then((r) => alive && setRun(r))
      .catch((err) => {
        if (!alive) return
        if (err?.response?.status === 503) setHidden(true)
        else setError(getApiErrorMessage(err, 'Could not read the Synnefo sync'))
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => load(), [load])

  const open = run && (run.status === 'QUEUED' || run.status === 'RUNNING')
  useEffect(() => {
    if (open) wasOpen.current = true
    else if (wasOpen.current && run) {
      wasOpen.current = false
      onFinished?.()
    }
    if (!open) return undefined
    const t = setInterval(load, POLL_MS)
    return () => clearInterval(t)
  }, [open, run, load, onFinished])

  async function fetchNow() {
    setStarting(true)
    setError(null)
    try {
      const res = await apiClient.post('/customer-sync/runs', {})
      setRun(res.data.data.run)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not start the fetch'))
    } finally {
      setStarting(false)
    }
  }

  if (hidden) return null
  const summary = syncRunSummary(run)
  return (
    <section className="mb-4 flex flex-col gap-3 rounded-card border border-line bg-card px-4 py-3 shadow-soft sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">Synnefo sync · every night at 03:00</p>
        <p className={`text-sm ${summary.tone === 'bad' ? 'text-bad' : 'text-muted'}`}>{run === undefined ? 'Loading…' : summary.text}</p>
        {summary.note && <p className="text-xs text-muted">{summary.note}</p>}
        {error && <p className="text-sm font-medium text-bad">{error}</p>}
      </div>
      <Button variant="secondary" onClick={fetchNow} loading={starting} disabled={open || run === undefined}>
        {!starting && <IconRefresh className="h-4 w-4" strokeWidth={1.8} />}
        {open ? 'Fetching…' : 'Fetch now'}
      </Button>
    </section>
  )
}
