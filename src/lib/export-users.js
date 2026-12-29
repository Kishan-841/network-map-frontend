import { ROLE_LABELS } from './roles'

/**
 * Users → Export user details (owner, 29 Dec 2026): every user as one .xlsx sheet, everything the API returns about a
 * login except the password (the API never sends it) and internal ids. Pure apart from `exportUsers`.
 * "Name" and "Employee ID" are the headers the employee-ID import reads, so the filled-in file can be uploaded back.
 */
const DATE_FORMAT = 'dd-mmm-yyyy'
const IST_MS = 5.5 * 60 * 60 * 1000

const text = (value) => (value === null || value === undefined || value === '' ? null : { value: String(value), type: String })
const yesNo = (value) => text(value ? 'Yes' : 'No')
/** The IST calendar day as a true date cell. */
const day = (iso) => {
  if (!iso) return null
  const ist = new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(0, 10)
  return { value: new Date(`${ist}T00:00:00Z`), type: Date, format: DATE_FORMAT }
}
const list = (values) => text([...new Set(values.filter(Boolean))].join(', '))

const COLUMNS = [
  { header: 'Name', width: 28, cell: (u) => text(u.name) },
  { header: 'Employee ID', width: 14, cell: (u) => text(u.employeeId) },
  { header: 'Email', width: 34, cell: (u) => text(u.email) },
  { header: 'Role', width: 22, cell: (u) => text(ROLE_LABELS[u.role] ?? u.role) },
  { header: 'Status', width: 12, cell: (u) => text(u.isActive ? 'Active' : 'Deactivated') },
  { header: 'Reports to', width: 28, cell: (u, nameOf) => text(nameOf(u.managerId)) },
  { header: 'Team leader', width: 28, cell: (u, nameOf) => text(nameOf(u.teamLeaderId)) },
  { header: 'Zones', width: 44, cell: (u) => list((u.assignedZones ?? []).map((z) => z.name)) },
  { header: 'Cities', width: 18, cell: (u) => list((u.pincodes ?? []).map((p) => p.city?.name)) },
  { header: 'Pincodes', width: 24, cell: (u) => list((u.pincodes ?? []).map((p) => p.pincode)) },
  { header: 'Can edit fibre', width: 14, cell: (u) => yesNo(u.canManageFiber) },
  { header: 'Can edit buildings', width: 18, cell: (u) => yesNo(u.canEditBuildings) },
  { header: 'Added on', width: 14, cell: (u) => day(u.createdAt) },
  { header: 'Last changed', width: 14, cell: (u) => day(u.updatedAt) },
]

/** `{ data, options }` for writeXlsxFile(data, options); users sorted by name. */
export function usersSheet(users) {
  const names = new Map(users.map((u) => [u.id, u.name]))
  const nameOf = (id) => (id ? (names.get(id) ?? null) : null)
  const sorted = [...users].sort((a, b) => a.name.localeCompare(b.name))
  return {
    data: [
      COLUMNS.map((c) => ({ value: c.header, fontWeight: 'bold' })),
      ...sorted.map((u) => COLUMNS.map((c) => c.cell(u, nameOf))),
    ],
    options: { sheet: 'Users', stickyRowsCount: 1, columns: COLUMNS.map((c) => ({ width: c.width })) },
  }
}

export const usersFileName = (now = new Date()) => `users-${new Date(now.getTime() + IST_MS).toISOString().slice(0, 10)}.xlsx`

/** Reads every user fresh and downloads the sheet. Returns how many were exported. */
export async function exportUsers(apiClient) {
  const res = await apiClient.get('/users')
  const users = res.data.data ?? []
  const { data, options } = usersSheet(users)
  const writeXlsxFile = (await import('write-excel-file/browser')).default
  await writeXlsxFile(data, options).toFile(usersFileName())
  return users.length
}
