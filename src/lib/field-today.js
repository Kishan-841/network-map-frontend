/** The web Today page (owner, 30 Nov 2026). Pure. */
export const ATTENDANCE_GROUPS = [
  { key: 'field', label: 'Field team', roles: ['TECHNICIAN', 'AREA_HEAD'] },
  { key: 'sales', label: 'Sales', roles: ['SALES_EXECUTIVE', 'TEAM_LEADER'] },
]

/** Today's attendance for one group: working now, came in late, day ended, off, and who has not started. */
export function todayAttendance(rows, group) {
  const roles = ATTENDANCE_GROUPS.find((g) => g.key === group)?.roles ?? []
  const mine = (rows ?? []).filter((r) => roles.includes(r.user.role))
  const out = { total: mine.length, working: 0, late: 0, ended: 0, off: 0, notStarted: [] }
  for (const r of mine) {
    if (r.state === 'OFF' || r.state === 'HOLIDAY') out.off += 1
    else if (!r.startedAt) out.notStarted.push(r.user)
    else if (r.endedAt) out.ended += 1
    else out.working += 1
    if (r.late) out.late += 1
  }
  out.notStarted.sort((a, b) => String(a.name).localeCompare(String(b.name)))
  return out
}
