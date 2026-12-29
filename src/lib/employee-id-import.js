/**
 * Users → Import employee IDs: reading the sheet and explaining the server's per-row answer
 * (spec docs/superpowers/specs/2026-12-21-employee-ids-design.md). The first sheet is read; the Name and
 * Employee ID columns are found by header in any order and spelling, extra columns ignored. Pure: no React,
 * no network.
 */
import { ROLE_LABELS } from './roles'

export const MAX_EMPLOYEE_ID_ROWS = 2000
export const EMPLOYEE_ID_MAX_LENGTH = 40

const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const NAME_WORDS = ['name', 'user name', 'username', 'employee name', 'emp name', 'full name', 'staff name']
const ID_WORDS = [
  'employee id', 'employeeid', 'emp id', 'empid', 'employee code', 'emp code', 'empcode', 'employee no',
  'emp no', 'employee number', 'staff id', 'emp id no',
]

/** Header cells → { name, employeeId } column indexes (-1 when absent). */
export function employeeIdColumns(headerCells) {
  const heads = headerCells.map(norm)
  const name = heads.findIndex((h) => NAME_WORDS.includes(h))
  const employeeId = heads.findIndex((h, i) => i !== name && ID_WORDS.includes(h))
  return { name, employeeId }
}

/** A sheet cell → the ID as text: numbers stay digits, a spreadsheet's "1042.0" loses its ".0". */
export function cleanEmployeeId(raw) {
  const s = String(raw ?? '').trim()
  return /^\d+\.0+$/.test(s) ? s.replace(/\.0+$/, '') : s
}

/**
 * Raw first-sheet rows → { rows: [{ row (1-based sheet line), name, employeeId }] }. The header row is the first
 * row holding both columns (title lines above it are skipped); fully blank rows are dropped. Throws a readable
 * Error when a column is missing.
 */
export function parseEmployeeIdSheet(rawRows) {
  const cols = rawRows.map((cells) => employeeIdColumns(cells ?? []))
  const headerIndex = cols.findIndex((c) => c.name >= 0 && c.employeeId >= 0)
  if (headerIndex === -1) {
    const partial = cols.find((c) => c.name >= 0 || c.employeeId >= 0)
    if (partial?.name >= 0) throw new Error('Missing column: Employee ID (or "Emp ID" / "Employee code")')
    if (partial?.employeeId >= 0) throw new Error('Missing column: Name (or "Employee name" / "User name")')
    throw new Error('No header row found — the sheet needs "Name" and "Employee ID" columns')
  }
  const col = cols[headerIndex]
  const rows = []
  rawRows.forEach((cells, idx) => {
    if (idx <= headerIndex) return
    const name = String(cells?.[col.name] ?? '').trim()
    const employeeId = cleanEmployeeId(cells?.[col.employeeId])
    if (!name && !employeeId) return
    rows.push({ row: idx + 1, name, employeeId })
  })
  return { rows }
}

export const EMPLOYEE_ID_TEMPLATE = [
  'employee-ids-template.csv',
  'Name,Employee ID\nRavi Rokade,EMP1042\nYogesh Joshi,1043\n',
]

// Display order of the preview groups.
export const OUTCOMES = {
  set: { label: 'Will be set', tone: 'ok' },
  unchanged: { label: 'Already set', tone: 'muted' },
  not_found: { label: 'No matching user', tone: 'warn' },
  taken: { label: 'ID already in use', tone: 'bad' },
  conflict: { label: 'Conflicting rows', tone: 'bad' },
  invalid: { label: 'Invalid rows', tone: 'bad' },
}

const roleLabel = (role) => ROLE_LABELS[role] ?? role

/** One server row → a short reason in plain words. */
export function outcomeReason(r) {
  switch (r.outcome) {
    case 'set': {
      const users = r.users ?? []
      const roles = users.map((u) => roleLabel(u.role)).join(' + ')
      const was = [...new Set(users.map((u) => u.previous).filter(Boolean))]
      const head = users.length > 1 ? `${users.length} logins: ${roles}` : roles
      return was.length ? `${head} · was ${was.join(', ')}` : head
    }
    case 'unchanged':
      return 'already set'
    case 'not_found':
      return 'no user with this name'
    case 'taken':
      return r.holder ? `ID belongs to ${r.holder}` : 'ID is given to a different name'
    case 'conflict':
      return 'name appears twice with different IDs'
    case 'invalid':
      if (!String(r.name ?? '').trim()) return 'name is blank'
      if (!String(r.employeeId ?? '').trim()) return 'employee ID is blank'
      return `employee ID is over ${EMPLOYEE_ID_MAX_LENGTH} characters`
    default:
      return r.outcome
  }
}

/** Server rows → [{ outcome, label, tone, rows }] in OUTCOMES order, empty groups dropped. */
export function groupByOutcome(rows) {
  return Object.entries(OUTCOMES)
    .map(([outcome, meta]) => ({ outcome, ...meta, rows: rows.filter((r) => r.outcome === outcome) }))
    .filter((g) => g.rows.length > 0)
}
