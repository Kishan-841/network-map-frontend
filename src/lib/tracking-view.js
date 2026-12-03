/**
 * The web Team map (part 7, spec docs/superpowers/specs/2026-11-30-technicians-07-tracking-design.md).
 * Same rules as the staff app's src/lib/trackingView.ts — change both together. Pure.
 */
const IST_MS = (5 * 60 + 30) * 60_000
const hm = (iso) => new Date(Date.parse(iso) + IST_MS).toISOString().slice(11, 16)

export function agoText(at, now = new Date()) {
  if (!at) return 'no location yet'
  const min = Math.floor((now.getTime() - Date.parse(at)) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  if (min < 24 * 60) {
    const h = Math.floor(min / 60)
    const m = min % 60
    return m ? `${h} h ${m} min ago` : `${h} h ago`
  }
  const days = Math.floor(min / (24 * 60))
  return days === 1 ? 'yesterday' : `${days} days ago`
}

/** Two missed 15-minute points: worth a look. */
export const isStale = (at, now = new Date()) => !at || now.getTime() - Date.parse(at) > 30 * 60_000

export const kmText = (m) => (m <= 0 ? '0 km' : `${(Math.round(m / 100) / 10).toFixed(1)} km`)

export function timeline(places, gaps) {
  const items = [
    ...places.map((p, i) => ({
      kind: 'place',
      key: `p${i}`,
      t: Date.parse(p.from),
      index: i,
      title: `Place ${i + 1} · ${p.from === p.to ? hm(p.from) : `${hm(p.from)}–${hm(p.to)}`}`,
      sub: p.count > 1 ? `${p.count} readings here` : '1 reading',
    })),
    ...gaps.map((g, i) => ({
      kind: 'gap',
      key: `g${i}`,
      t: Date.parse(g.from) + 1,
      title: `${g.reason === 'GPS_OFF' ? 'GPS off' : 'No location'} ${hm(g.from)}–${hm(g.to)}`,
      sub: g.reason === 'GPS_OFF' ? 'The phone reported location switched off' : 'No point came in (phone off, no signal or app stopped)',
    })),
  ]
  return items.sort((a, b) => a.t - b.t)
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** A "Ravi · 12 min" pin as an SVG data URL for a Google Maps marker (red when stale). */
export function pillSvg(name, age, stale) {
  const text = `${esc(name)} · ${esc(age)}`
  const w = Math.max(70, Math.round(text.length * 6.6) + 20)
  const bg = stale ? '#DC2626' : '#111827'
  const dot = stale ? '#DC2626' : '#A3F000'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="46"><rect x="0.5" y="0.5" rx="10" width="${w - 1}" height="24" fill="${bg}"/><text x="${w / 2}" y="17" font-family="Inter,Arial,sans-serif" font-size="12" fill="#fff" text-anchor="middle">${text}</text><circle cx="${w / 2}" cy="36" r="7" fill="${dot}" stroke="#fff" stroke-width="2.5"/></svg>`
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}
