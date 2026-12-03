/**
 * One line about the latest whole-Synnefo customer pull (spec 2026-12-03-synnefo-all-customers), for the card on
 * /customers. `run` is a CustomerSyncRun (with `report` for a finished one), null when it never ran.
 * @returns {{ text: string, note?: string|null, tone?: 'bad' }}
 */
export function syncRunSummary(run, now = new Date()) {
  if (!run) return { text: 'Not fetched yet' }
  if (run.status === 'QUEUED') return { text: 'Waiting to start…' }
  if (run.status === 'RUNNING') {
    return { text: run.pagesTotal ? `Reading Synnefo… page ${run.pagesDone ?? 0} of ${run.pagesTotal}` : 'Reading Synnefo…' }
  }
  const when = run.finishedAt ? when_(run.finishedAt, now) : ''
  if (run.status === 'FAILED') return { text: `Last fetch failed ${when} — ${run.error ?? 'unknown error'}`, tone: 'bad' }
  const b = run.report?.breakdown ?? {}
  const n = (v) => Number(v ?? 0).toLocaleString('en-IN')
  const parts = [`Last fetched ${when}`, `${n(run.createdCount)} new`, `${n(run.updatedCount)} updated`]
  if (b.deleted != null) parts.push(`${n(b.deleted)} removed`)
  if (b.noBuilding != null) parts.push(`${n(b.noBuilding)} without a building`)
  return { text: parts.join(' · '), note: run.report?.deleteSkipped ?? null }
}

/** "3 Dec, 3:21 am" in IST (the year only when it isn't this year's). */
function when_(iso, now) {
  const d = new Date(iso)
  const sameYear = d.getFullYear() === now.getFullYear()
  const date = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), timeZone: 'Asia/Kolkata' }).format(d)
  const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
    .format(d)
    .toLowerCase()
  return `${date}, ${time}`
}
