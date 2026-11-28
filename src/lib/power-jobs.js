/** Power jobs on the web (spec docs/superpowers/specs/2026-11-28-technicians-06-power-jobs-design.md). Pure. */
export const POWER_STATUS = {
  OPEN: { text: 'Open', tone: 'warn' },
  DONE: { text: 'Done', tone: 'ok' },
}

/** "2 × Splitter 1×8, 1 × Tiffin closure" from a [{ key, qty }] list or a report's { key: qty } total. */
export function materialsText(materials, catalogue) {
  const list = Array.isArray(materials) ? materials : Object.entries(materials ?? {}).map(([key, qty]) => ({ key, qty }))
  if (!list.length) return 'None'
  const label = (key) => catalogue?.find((m) => m.key === key)?.label ?? key
  return list.map((m) => `${m.qty} × ${label(m.key)}`).join(', ')
}

/** Customers after minus before, signed; '' until the after part exists. */
export function gainText(before, after) {
  if (after == null) return ''
  const d = after - before
  return d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0'
}

export function matchJob(j, q) {
  const t = q.trim().toLowerCase()
  if (!t) return true
  return [j.buildingName, j.zone?.name, j.operator?.name, j.createdBy?.name].some((v) => v && v.toLowerCase().includes(t))
}

const PLURAL = { Closure: 'Closures', Cassette: 'Cassettes', Splitter: 'Splitters' }

/** Materials grouped by type (Closures, Cassettes, Splitters, Fibre in, Fibre out), catalogue order. */
export function groupMaterials(materials, catalogue) {
  const qty = new Map((Array.isArray(materials) ? materials.map((m) => [m.key, m.qty]) : Object.entries(materials ?? {})))
  const out = []
  for (const m of catalogue ?? []) {
    if (!qty.has(m.key)) continue
    let g = out.find((x) => x.group === m.group)
    if (!g) out.push((g = { group: m.group, title: PLURAL[m.group] ?? m.group, items: [] }))
    g.items.push({ key: m.key, label: m.short ?? m.label, qty: qty.get(m.key) })
  }
  const known = new Set((catalogue ?? []).map((m) => m.key))
  const other = [...qty].filter(([k]) => !known.has(k)).map(([key, q]) => ({ key, label: key, qty: q }))
  if (other.length) out.push({ group: 'Other', title: 'Other', items: other })
  return out
}
