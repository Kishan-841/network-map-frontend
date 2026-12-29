import { describe, it, expect } from 'vitest'
import writeXlsxFile from 'write-excel-file/node'
import readXlsxFile from 'read-excel-file/node'
import { usersFileName, usersSheet } from '../export-users'

const base = { isActive: true, canManageFiber: false, canEditBuildings: false, assignedZones: [], pincodes: [], managerId: null, teamLeaderId: null, createdAt: '2026-11-27T20:00:00Z', updatedAt: '2026-12-01T05:00:00Z' }
const USERS = [
  { ...base, id: 'h', name: 'Head One', email: 'head@x.in', role: 'AREA_HEAD' },
  { ...base, id: 't', name: 'Asha', email: 'asha@x.in', role: 'TECHNICIAN', managerId: 'h', employeeId: '0012', isActive: false, canManageFiber: true, assignedZones: [{ id: 'z1', name: 'Wakad' }, { id: 'z2', name: 'Baner' }], passwordHash: 'SECRET' },
  { ...base, id: 'a', name: 'Zed', email: 'zed@x.in', role: 'ACQUISITION_AGENT', teamLeaderId: 'gone', pincodes: [{ pincode: '411001', city: { name: 'Pune' } }, { pincode: '411002', city: { name: 'Pune' } }] },
]

const read = async () => {
  const { data, options } = usersSheet(USERS)
  const [sheet] = await readXlsxFile(await writeXlsxFile(data, options).toBuffer())
  const [head, ...rows] = sheet.data
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])))
}

describe('users export', () => {
  it('writes every user, by name, with readable details', async () => {
    const rows = await read()
    expect(rows.map((r) => r.Name)).toEqual(['Asha', 'Head One', 'Zed'])
    expect(rows[0]).toMatchObject({ 'Employee ID': '0012', Email: 'asha@x.in', Role: 'Technician', Status: 'Deactivated', 'Reports to': 'Head One', Zones: 'Wakad, Baner', 'Can edit fibre': 'Yes', 'Can edit buildings': 'No' })
    expect(rows[2]).toMatchObject({ Cities: 'Pune', Pincodes: '411001, 411002', 'Employee ID': null, 'Team leader': null })
  })
  it('dates are the Indian calendar day', async () => {
    expect((await read())[0]['Added on'].toISOString().slice(0, 10)).toBe('2026-11-28')
    expect(usersFileName(new Date('2026-12-29T20:00:00Z'))).toBe('users-2026-12-30.xlsx')
  })
  it('never carries a password, even if one were sent', () => {
    const { data } = usersSheet(USERS)
    expect(JSON.stringify(data)).not.toContain('SECRET')
    expect(data[0].some((c) => /password/i.test(c.value))).toBe(false)
  })
})
