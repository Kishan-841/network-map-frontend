/** Fibre cut reports on the web (spec docs/superpowers/specs/2026-11-27-technicians-04-fibre-cuts-design.md). Pure. */
export const CUT_STATUS = {
  DRAFT: { text: 'Not sent yet', chip: 'bg-line/60 text-muted' },
  REPORTED: { text: 'Waiting for approval', chip: 'bg-warn-tint text-warn' },
  APPROVED: { text: 'Approved — waiting for the after photo', chip: 'bg-warn-tint text-warn' },
  REJECTED: { text: 'Rejected', chip: 'bg-bad-tint text-bad' },
  CLOSED: { text: 'Closed', chip: 'bg-ok-tint text-ok' },
}

export const cutActions = (status) => ({ approve: status === 'REPORTED' || status === 'REJECTED', reject: status === 'REPORTED' })
