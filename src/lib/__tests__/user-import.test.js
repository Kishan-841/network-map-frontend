import { describe, it, expect } from 'vitest'
import { canonRole, mapColumns, nameFromEmail, parseUserSheet, unknownRoles } from '../user-import'

// Users → Import users (spec docs/superpowers/specs/2026-12-07-technician-bulk-import-design.md).
describe('mapColumns', () => {
  it('finds every column whatever its spelling or order, and ignores extras', () => {
    expect(mapColumns(['Pwd', 'Notes', 'TL', 'Designation', 'Email ID', 'Zones', 'Full name'])).toEqual({
      password: 0,
      reportsTo: 2,
      role: 3,
      email: 4,
      zone: 5,
      name: 6,
    })
    expect(mapColumns(['E-mail', 'Password', 'Role', 'Area', 'Reporting to']).zone).toBe(3)
    expect(mapColumns(['E-mail', 'Password', 'Role', 'Area', 'Reporting to']).reportsTo).toBe(4)
    for (const h of ['Team lead', 'Area head', 'Under', 'Manager', 'Reports To (email)', 'TL email']) {
      expect(mapColumns(['Email', h]).reportsTo).toBe(1)
    }
    expect(mapColumns(['Login', 'Pass']).email).toBe(0)
  })
  it('"Zone name" is the zone and "User name" is not the name', () => {
    const c = mapColumns(['Email', 'Zone name', 'User name'])
    expect(c.zone).toBe(1)
    expect(c.name).toBe(-1)
  })
})

describe('nameFromEmail', () => {
  it('turns the part before @ into words', () => {
    expect(nameFromEmail('ravi.patil@x.in')).toBe('Ravi Patil')
    expect(nameFromEmail('ravi_p2@x')).toBe('Ravi P2')
    expect(nameFromEmail('')).toBe('')
  })
})

describe('canonRole', () => {
  it('TL means team leader for sales and area head for technicians', () => {
    expect(canonRole('TL', 'sales')).toBe('TEAM_LEADER')
    expect(canonRole('TL', 'technicians')).toBe('AREA_HEAD')
    expect(canonRole('Team lead', 'technicians')).toBe('AREA_HEAD')
    expect(canonRole('area_head', 'technicians')).toBe('AREA_HEAD')
    expect(canonRole(' Technician ', 'technicians')).toBe('TECHNICIAN')
    expect(canonRole('Tech', 'technicians')).toBe('TECHNICIAN')
    expect(canonRole('Sales executive', 'sales')).toBe('SALES_EXECUTIVE')
    expect(canonRole('Technician', 'sales')).toBeNull()
    expect(canonRole('Pilot', 'technicians')).toBeNull()
  })
})

describe('parseUserSheet', () => {
  const sheet = [
    ['Technician team, December'],
    ['Zone', 'E-mail', 'Pwd', 'Designation', 'Under'],
    ['Kothrud ; Baner, ', 'ravi.patil@x.in', 'Passw0rd1', 'TL', ''],
    ['', '', '', '', ''],
    ['', 'amit@x.in', 'Passw0rd2', 'Technician', 'ravi.patil@x.in'],
  ]
  it('reads rows under the header row, names from emails, zones split, blank lines dropped', () => {
    const { rows } = parseUserSheet(sheet, 'technicians')
    expect(rows).toEqual([
      { row: 3, name: 'Ravi Patil', email: 'ravi.patil@x.in', password: 'Passw0rd1', roleRaw: 'TL', role: 'AREA_HEAD', reportsTo: '', zoneNames: ['Kothrud', 'Baner'] },
      { row: 5, name: 'Amit', email: 'amit@x.in', password: 'Passw0rd2', roleRaw: 'Technician', role: 'TECHNICIAN', reportsTo: 'ravi.patil@x.in', zoneNames: [] },
    ])
  })
  it('says what is missing', () => {
    expect(() => parseUserSheet([['Name', 'Phone']], 'technicians')).toThrow(/Email/)
    expect(() => parseUserSheet([['Email', 'Role']], 'technicians')).toThrow(/Password/)
    expect(() => parseUserSheet([['Email', 'Password']], 'technicians')).toThrow(/Role/)
  })
})

// Final review fixes (7 Dec 2026).
describe('review fixes', () => {
  it('a title line mentioning login/mail is not taken as the header', () => {
    const { rows } = parseUserSheet(
      [['Technician list (login)'], ['Email', 'Password', 'Role'], ['a@x.in', 'Passw0rd1', 'Technician']],
      'technicians',
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].email).toBe('a@x.in')
  })
  it('"Reports to (name)" is not the name, and "Leader email" beats "Leader name" for reports-to', () => {
    const a = mapColumns(['Email', 'Password', 'Role', 'Reports to (name)', 'Reports to email'])
    expect(a.name).toBe(-1)
    expect(a.reportsTo).toBe(4)
    const b = mapColumns(['Email', 'Password', 'Role', 'Leader name', 'Leader email'])
    expect(b.reportsTo).toBe(4)
    expect(b.name).toBe(-1)
  })
  it('"Head office" is not reports-to', () => {
    expect(mapColumns(['Mobile', 'Email', 'Password', 'Role', 'Head office']).reportsTo).toBe(-1)
  })
  it('on the sales side, Area / Region are not the zone column (only on the technicians side)', () => {
    expect(mapColumns(['Email', 'Area'], 'sales').zone).toBe(-1)
    expect(mapColumns(['Email', 'Zone'], 'sales').zone).toBe(1)
    expect(mapColumns(['Email', 'Area'], 'technicians').zone).toBe(1)
  })
  it('a role word the chosen team does not use is flagged, never sent through', () => {
    const { rows } = parseUserSheet([['Email', 'Password', 'Role'], ['a@x.in', 'p', 'Sales manager']], 'technicians')
    expect(rows[0].role).toBeNull()
    expect(unknownRoles(rows)).toEqual(['Sales manager'])
  })
})
