/**
 * Users → Import users: reading the sheet (spec docs/superpowers/specs/2026-12-07-technician-bulk-import-design.md).
 * Columns are found by their header in any order, with forgiving spellings; extra columns are ignored.
 * `team` ('sales' | 'technicians') decides what role words mean — "TL" is a sales team leader in one and an
 * area head (the technicians' lead) in the other. Pure: no React, no network.
 */

const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

// Exact header spellings (after norm), per field.
const EXACT = {
  email: ['email', 'e mail', 'email id', 'emailid', 'email address', 'mail', 'mail id', 'login', 'login id', 'login email', 'user email'],
  password: ['password', 'pass', 'pwd', 'passcode', 'pass word', 'login password'],
  role: ['role', 'designation', 'type', 'user type', 'position', 'post', 'job role'],
  zone: ['zone', 'zones', 'zone name', 'zone names', 'area', 'areas', 'region'],
  reportsTo: [
    'reports to', 'report to', 'reports to email', 'reporting', 'reporting to', 'reporting manager', 'manager',
    'manager email', 'tl', 'tl email', 'team lead', 'team lead email', 'team leader', 'team leader email', 'area head',
    'area head email', 'head', 'lead', 'under', 'supervisor',
  ],
  name: ['name', 'full name', 'employee name', 'staff name', 'technician name', 'person'],
}

// When no exact spelling matched: the first rule a header fits (zone before name, so "Zone name" is a zone).
const LOOSE = [
  ['zone', (h) => /\bzones?\b/.test(h)],
  ['reportsTo', (h) => /\breport|\bunder\b|\bmanager\b|\btl\b|\blead(er)?\b|\bhead\b/.test(h)],
  ['email', (h) => /mail|\blogin\b/.test(h)],
  ['password', (h) => /pass|\bpwd\b/.test(h)],
  ['role', (h) => /\brole\b|designation/.test(h)],
  ['name', (h) => /\bname\b/.test(h) && !/\b(user|login|file|zone)\b/.test(h)],
]

/** Header cells → the column index of each field (-1 when absent). */
export function mapColumns(headerCells) {
  const heads = headerCells.map(norm)
  const col = { name: -1, email: -1, password: -1, role: -1, zone: -1, reportsTo: -1 }
  const taken = new Set()
  for (const [field, words] of Object.entries(EXACT)) {
    const i = heads.findIndex((h, idx) => !taken.has(idx) && words.includes(h))
    if (i >= 0) {
      col[field] = i
      taken.add(i)
    }
  }
  heads.forEach((h, idx) => {
    if (taken.has(idx) || !h) return
    const hit = LOOSE.find(([field, test]) => col[field] === -1 && test(h))
    if (hit) {
      col[hit[0]] = idx
      taken.add(idx)
    }
  })
  return col
}

const ROLE_WORDS = {
  sales: {
    SALES_MANAGER: ['sales manager', 'sm', 'manager'],
    TEAM_LEADER: ['team leader', 'team lead', 'tl', 'leader'],
    SALES_EXECUTIVE: ['sales executive', 'se', 'executive', 'exec'],
  },
  technicians: {
    AREA_HEAD: ['area head', 'head', 'tl', 'team lead', 'team leader', 'lead', 'tech lead', 'technician lead', 'tl of technician', 'tl of technicians'],
    TECHNICIAN: ['technician', 'technicians', 'tech', 'field technician'],
  },
}

/** A Role cell → the role it means for this team, or null. */
export function canonRole(raw, team) {
  const r = norm(raw)
  for (const [role, words] of Object.entries(ROLE_WORDS[team] ?? {})) if (words.includes(r)) return role
  return null
}

/** "ravi.patil@x.in" → "Ravi Patil" — for sheets without a Name column. */
export function nameFromEmail(email) {
  const local = String(email ?? '').split('@')[0]
  return local
    .split(/[._\-+\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ')
}

const FIELD_LABEL = { email: 'Email', password: 'Password', role: 'Role' }

/**
 * Raw sheet rows → { rows }, each { row (sheet line), name, email, password, roleRaw, role, reportsTo, zoneNames }.
 * The header row is the first row with an email column (title lines above it are skipped). Throws a readable
 * Error when the header or a required column is missing.
 */
export function parseUserSheet(rawRows, team) {
  const headerIndex = rawRows.findIndex((cells) => mapColumns(cells).email >= 0)
  if (headerIndex === -1) throw new Error('No header row found — the sheet needs an "Email" column')
  const col = mapColumns(rawRows[headerIndex])
  for (const field of ['email', 'password', 'role']) {
    if (col[field] === -1) throw new Error(`Missing required column: ${FIELD_LABEL[field]}`)
  }
  const cell = (cells, field) => (col[field] >= 0 ? String(cells[col[field]] ?? '').trim() : '')
  const rows = []
  rawRows.forEach((cells, idx) => {
    if (idx <= headerIndex) return
    const email = cell(cells, 'email')
    const given = cell(cells, 'name')
    if (!email && !given) return // blank or footer line
    const roleRaw = cell(cells, 'role')
    rows.push({
      row: idx + 1,
      name: given || nameFromEmail(email),
      email,
      password: cell(cells, 'password'),
      roleRaw,
      role: canonRole(roleRaw, team),
      reportsTo: cell(cells, 'reportsTo'),
      zoneNames: cell(cells, 'zone')
        .split(/[,;\n]/)
        .map((z) => z.trim())
        .filter(Boolean),
    })
  })
  return { rows }
}
