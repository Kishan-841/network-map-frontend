/**
 * Area heads and their technicians on the Users page (owner, 30 Nov 2026), from the user
 * directory: a technician's head is `managerId`. Pure.
 */
const byName = (a, b) => String(a.name).localeCompare(String(b.name))

export function teamIndex(users) {
  const list = users ?? []
  const byId = new Map(list.map((u) => [u.id, u]))
  const teams = new Map()
  for (const u of list) {
    if (u.role !== 'TECHNICIAN' || !u.managerId) continue
    if (!teams.has(u.managerId)) teams.set(u.managerId, [])
    teams.get(u.managerId).push(u)
  }
  for (const t of teams.values()) t.sort(byName)
  return {
    headOf(id) {
      const u = byId.get(id)
      const head = u?.role === 'TECHNICIAN' ? byId.get(u.managerId) : null
      return head?.role === 'AREA_HEAD' ? { id: head.id, name: head.name, role: head.role } : null
    },
    teamOf: (headId) => teams.get(headId) ?? [],
    areaHeads: list.filter((u) => u.role === 'AREA_HEAD').sort(byName),
  }
}
