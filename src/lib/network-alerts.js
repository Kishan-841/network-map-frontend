/**
 * Network alerts — the OLT portal's incidents (spec docs/superpowers/specs/2026-12-04-olt-network-alerts-design.md).
 * The same rules as the staff app's src/lib/networkAlerts.ts — change both together.
 */
export function causeLabel(cause, kind) {
  if (cause === 'fiber') return 'Probable fibre cut'
  if (cause === 'power' || kind === 'area_power') return 'Area power cut'
  if (kind === 'olt_outage') return 'OLT down'
  if (kind === 'uplink_outage') return 'Uplink down'
  return 'PON down'
}

/** StatusPill / SummaryTile tone. */
export const causeTone = (cause) => (cause === 'fiber' ? 'bad' : cause === 'power' ? 'warn' : 'muted')

export function durationText(fromIso, toIso, now) {
  const min = Math.floor(((toIso ? Date.parse(toIso) : now.getTime()) - Date.parse(fromIso)) / 60_000)
  if (min < 1) return '<1 m'
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  const m = min % 60
  if (d >= 7) return `${d} d`
  if (d) return h ? `${d} d ${h} h` : `${d} d`
  if (h) return m ? `${h} h ${m} m` : `${h} h`
  return `${m} m`
}

export function updatedText(lastOkAt, now) {
  if (!lastOkAt) return 'Not updated yet'
  const min = Math.floor((now.getTime() - Date.parse(lastOkAt)) / 60_000)
  if (min < 1) return 'Updated just now'
  if (min < 60) return `Updated ${min} min ago`
  return `Updated ${Math.floor(min / 60)} h ago`
}

/** The portal lists only some of the customers down, so "found here" is said apart. */
export function customersLine({ customerCount, matchedCustomers }) {
  if (!customerCount) return 'No customers listed'
  const down = `${customerCount} customer${customerCount === 1 ? '' : 's'} down`
  return matchedCustomers && matchedCustomers !== customerCount ? `${down} · ${matchedCustomers} found here` : down
}
