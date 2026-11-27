/**
 * Attendance on the web (spec docs/superpowers/specs/2026-11-27-technicians-02-attendance-design.md).
 * The API computes each day's state; these only name and colour it. Pure, unit-tested.
 */
export const STATE_TEXT = {
  PRESENT: 'Present',
  LATE: 'Late',
  LEFT_EARLY: 'Left early',
  WORKING: 'Working',
  NOT_STARTED: 'Not started',
  NOT_ENDED: 'Day not ended',
  ABSENT: 'Absent',
  OFF: 'Off',
  HOLIDAY: 'Holiday',
  MARKED_PRESENT: 'Marked present',
  MARKED_ABSENT: 'Marked absent',
  NONE: '',
}

const OK = 'bg-ok-tint text-ok'
const WARN = 'bg-warn-tint text-warn'
const BAD = 'bg-bad-tint text-bad'
const MUTED = 'bg-line/60 text-muted'
export const STATE_CHIP = {
  PRESENT: OK,
  MARKED_PRESENT: OK,
  WORKING: OK,
  LATE: WARN,
  LEFT_EARLY: WARN,
  NOT_ENDED: WARN,
  ABSENT: BAD,
  MARKED_ABSENT: BAD,
  NOT_STARTED: MUTED,
  OFF: MUTED,
  HOLIDAY: MUTED,
  NONE: MUTED,
}

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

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

/** Where they were, as a Google Maps link (null without a location). */
export const mapsLink = (lat, lng) => (lat == null || lng == null ? null : `https://www.google.com/maps?q=${lat},${lng}`)

/** Which summary card a day state counts towards on the Day view. */
const BUCKETS = {
  PRESENT: 'present',
  MARKED_PRESENT: 'present',
  LEFT_EARLY: 'present',
  NOT_ENDED: 'present',
  LATE: 'late',
  WORKING: 'working',
  NOT_STARTED: 'notStarted',
  ABSENT: 'absent',
  MARKED_ABSENT: 'absent',
  OFF: 'off',
  HOLIDAY: 'off',
}
export const bucketOf = (state) => BUCKETS[state] ?? 'other'

const TONE_OF = {
  PRESENT: 'ok',
  MARKED_PRESENT: 'ok',
  WORKING: 'info',
  LATE: 'warn',
  LEFT_EARLY: 'warn',
  NOT_ENDED: 'warn',
  ABSENT: 'bad',
  MARKED_ABSENT: 'bad',
  NOT_STARTED: 'muted',
  OFF: 'muted',
  HOLIDAY: 'muted',
}
export const stateTone = (state) => TONE_OF[state] ?? 'muted'

/** '8h 45m' between two times, or null. */
export function hoursBetween(from, to) {
  if (!from || !to) return null
  const mins = Math.max(0, Math.round((new Date(to) - new Date(from)) / 60000))
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`
}
