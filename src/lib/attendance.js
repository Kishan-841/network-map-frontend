/**
 * Attendance on the web, as the HRMS has it (spec docs/superpowers/specs/2026-12-29-hrms-attendance-design.md).
 * Punches, leave and offs are made there; the API works out each day's state and these only name, group and colour it.
 * Pure, unit-tested.
 */
export const STATE_TEXT = {
  PRESENT: 'Present',
  LATE: 'Late',
  LEFT_EARLY: 'Left early',
  HALF_DAY: 'Half day',
  WORKING: 'Working',
  NOT_STARTED: 'Not punched in',
  NOT_ENDED: 'No punch out',
  ABSENT: 'Absent',
  LEAVE: 'On leave',
  LEAVE_REQUESTED: 'Leave requested',
  OFF: 'Weekly off',
  OFF_REQUESTED: 'Off requested',
  HOLIDAY: 'Holiday',
  OTHER: 'HR entry',
  NONE: '',
  // Why nothing can be shown (`problem` on a row).
  NO_ID: 'No employee ID',
  NOT_SYNCED: 'Not copied yet',
  NOT_IN_HRMS: 'Not in the HRMS',
  LEFT: 'Left in the HRMS',
}

export const PROBLEM_TEXT = {
  NO_ID: 'Add their employee ID in Users. Their HRMS attendance shows after the next copy.',
  NOT_SYNCED: 'The HRMS is copied every 10 minutes. Look again shortly.',
  NOT_IN_HRMS: 'Nobody in the HRMS has this employee ID. Correct it in Users.',
  LEFT: 'The HRMS says this employee ID has left. Correct it in Users if it is the wrong one.',
}

/** Monday-first weeks of 'YYYY-MM-DD' (null outside the month). */
export function monthGrid(month) {
  const [y, m] = month.split('-').map(Number)
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const cells = Array(lead).fill(null)
  for (let d = 1; d <= count; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`)
  while (cells.length % 7) cells.push(null)
  const weeks = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

export function shiftMonth(month, by) {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}

const IST_MS = (5 * 60 + 30) * 60_000
export const istTime = (iso) => (iso ? new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(11, 16) : '—')
export const istToday = (now = new Date()) => new Date(now.getTime() + IST_MS).toISOString().slice(0, 10)
export const istMonth = (now = new Date()) => istToday(now).slice(0, 7)

/** Which summary card a day state counts towards on the Day view. */
const BUCKETS = {
  PRESENT: 'present',
  LEFT_EARLY: 'present',
  NOT_ENDED: 'present',
  LATE: 'late',
  HALF_DAY: 'late',
  WORKING: 'working',
  NOT_STARTED: 'notStarted',
  ABSENT: 'absent',
  LEAVE: 'leave',
  LEAVE_REQUESTED: 'leave',
  OFF: 'off',
  OFF_REQUESTED: 'off',
  HOLIDAY: 'off',
  NO_ID: 'fix',
  NOT_SYNCED: 'fix',
  NOT_IN_HRMS: 'fix',
  LEFT: 'fix',
}
export const bucketOf = (state) => BUCKETS[state] ?? 'other'

const TONE_OF = {
  PRESENT: 'ok',
  WORKING: 'info',
  LATE: 'warn',
  LEFT_EARLY: 'warn',
  HALF_DAY: 'warn',
  NOT_ENDED: 'warn',
  LEAVE_REQUESTED: 'warn',
  OFF_REQUESTED: 'warn',
  ABSENT: 'bad',
  NO_ID: 'warn',
  NOT_IN_HRMS: 'warn',
  LEFT: 'warn',
}
export const stateTone = (state) => TONE_OF[state] ?? 'muted'

/** A month in four numbers. Half days are their own number, not counted as present. */
export function monthTally(days) {
  const t = { present: 0, halfDay: 0, absent: 0, leave: 0 }
  for (const { state } of days ?? []) {
    if (['PRESENT', 'LATE', 'LEFT_EARLY', 'NOT_ENDED', 'WORKING'].includes(state)) t.present += 1
    else if (state === 'HALF_DAY') t.halfDay += 1
    else if (state === 'ABSENT') t.absent += 1
    else if (state === 'LEAVE') t.leave += 1
  }
  return t
}

/** '8h 45m' between two times, or null. */
export function hoursBetween(from, to) {
  if (!from || !to) return null
  const mins = Math.max(0, Math.round((new Date(to) - new Date(from)) / 60000))
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`
}
