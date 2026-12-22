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

/**
 * Who fixed it + several photos (spec docs/superpowers/specs/2026-12-21-fibre-cut-vendor-photos-design.md).
 * Every before / after photo; an older server sends only the single fields, so fall back to those.
 */
const photoList = (urls, single) => (Array.isArray(urls) && urls.length ? urls.filter(Boolean) : single ? [single] : [])
export const cutPhotos = (c) => ({ before: photoList(c.beforePhotoUrls, c.beforePhotoUrl), after: photoList(c.afterPhotoUrls, c.afterPhotoUrl) })

/** A 10-digit Indian mobile shown as "98220 12345"; anything else as given. */
export function phoneDisplay(phone) {
  if (!phone) return ''
  const d = String(phone).replace(/\D/g, '')
  const ten = d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d
  return ten.length === 10 ? `${ten.slice(0, 5)} ${ten.slice(5)}` : String(phone)
}

/**
 * Who fixes it, chosen when the cut is reported (owner, 22 Dec 2026): { label, text, phone?, tel?, workers? },
 * or null when the app didn't say (older builds). "To be fixed by" until the cut is closed.
 */
export function fixedByInfo(c) {
  const label = c.status === 'CLOSED' ? 'Fixed by' : 'To be fixed by'
  if (c.fixedBy === 'OWN_TEAM') return { label, text: 'Our team' }
  if (c.fixedBy !== 'VENDOR') return null
  const out = { label, text: c.vendorName ? `Vendor — ${c.vendorName}` : 'Vendor' }
  if (c.vendorWorkers) out.workers = c.vendorWorkers
  const shown = phoneDisplay(c.vendorPhone)
  if (shown) {
    out.phone = shown
    out.tel = `tel:${/^\d{5} \d{5}$/.test(shown) ? `+91${shown.replace(' ', '')}` : String(c.vendorPhone).replace(/[^\d+]/g, '')}`
  }
  return out
}
