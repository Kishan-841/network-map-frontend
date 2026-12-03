/** Fibre cut reports on the web (spec docs/superpowers/specs/2026-11-27-technicians-04-fibre-cuts-design.md). Pure. */
export const CUT_STATUS = {
  DRAFT: { text: 'Not sent yet', chip: 'bg-line/60 text-muted', tone: 'muted' },
  REPORTED: { text: 'Waiting for approval', chip: 'bg-warn-tint text-warn', tone: 'warn' },
  APPROVED: { text: 'Waiting for the repair', chip: 'bg-warn-tint text-warn', tone: 'info' },
  REJECTED: { text: 'Rejected', chip: 'bg-bad-tint text-bad', tone: 'bad' },
  CLOSED: { text: 'Closed', chip: 'bg-ok-tint text-ok', tone: 'ok' },
}

/** Rows matching a search: route, zone, operator, reporter, the cut / new fibre IDs. */
export function matchCut(c, q) {
  const t = q.trim().toLowerCase()
  if (!t) return true
  return [c.routeName, c.zone?.name, c.operator?.name, c.createdBy?.name, c.fiber?.name, c.cutFiberLabel, c.repairFiberLabel].some((v) => v && v.toLowerCase().includes(t))
}

export const cutActions = (status) => ({ approve: status === 'REPORTED' || status === 'REJECTED', reject: status === 'REPORTED' })
