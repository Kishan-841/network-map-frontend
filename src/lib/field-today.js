/** The web Today page (owner, 30 Nov 2026). Pure. */
export const ATTENDANCE_GROUPS = [
  { key: 'field', label: 'Field team', roles: ['TECHNICIAN', 'AREA_HEAD'] },
  { key: 'sales', label: 'Sales', roles: ['SALES_EXECUTIVE', 'TEAM_LEADER'] },
]

const AWAY = new Set(['OFF', 'OFF_REQUESTED', 'HOLIDAY', 'LEAVE', 'LEAVE_REQUESTED'])

/** Today's attendance for one group: working now, came in late, day ended, away (off or on leave),
 * who has not punched in, and whose employee ID needs fixing (their attendance is unknown). */
export function todayAttendance(rows, group) {
  const roles = ATTENDANCE_GROUPS.find((g) => g.key === group)?.roles ?? []
  const mine = (rows ?? []).filter((r) => roles.includes(r.user.role))
  const out = { total: mine.length, working: 0, late: 0, ended: 0, off: 0, unknown: 0, notStarted: [] }
  for (const r of mine) {
    if (r.problem) out.unknown += 1
    else if (!r.startedAt && AWAY.has(r.state)) out.off += 1
    else if (!r.startedAt) out.notStarted.push(r.user)
    else if (r.endedAt) out.ended += 1
    else out.working += 1
    if (r.late) out.late += 1
  }
  out.notStarted.sort((a, b) => String(a.name).localeCompare(String(b.name)))
  return out
}
