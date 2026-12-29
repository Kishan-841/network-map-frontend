import { describe, it, expect } from 'vitest'
import {
  cleanEmployeeId,
  employeeIdColumns,
  parseEmployeeIdSheet,
  EMPLOYEE_ID_TEMPLATE,
  outcomeReason,
  groupByOutcome,
} from '../employee-id-import'

// Users → Import employee IDs (spec docs/superpowers/specs/2026-12-21-employee-ids-design.md).
describe('employeeIdColumns', () => {
  it('finds name and ID columns whatever the spelling, case or spacing', () => {
    expect(employeeIdColumns(['Name', 'Employee ID'])).toEqual({ name: 0, employeeId: 1 })
    expect(employeeIdColumns(['Emp Code', 'Notes', ' employee  NAME '])).toEqual({ name: 2, employeeId: 0 })
    expect(employeeIdColumns(['User name', 'EmpID'])).toEqual({ name: 0, employeeId: 1 })
    expect(employeeIdColumns(['Employee code', 'Full name'])).toEqual({ name: 1, employeeId: 0 })
    expect(employeeIdColumns(['Emp. ID', 'Name'])).toEqual({ name: 1, employeeId: 0 })
  })
  it('-1 when a column is absent', () => {
    expect(employeeIdColumns(['Name', 'Phone'])).toEqual({ name: 0, employeeId: -1 })
  })
})

describe('cleanEmployeeId', () => {
  it('keeps IDs as text, drops a spreadsheet ".0", trims', () => {
    expect(cleanEmployeeId(1042)).toBe('1042')
    expect(cleanEmployeeId('1042.0')).toBe('1042')
    expect(cleanEmployeeId(' EMP12 ')).toBe('EMP12')
    expect(cleanEmployeeId('0042')).toBe('0042')
    expect(cleanEmployeeId('12.5')).toBe('12.5')
    expect(cleanEmployeeId(null)).toBe('')
  })
})

describe('parseEmployeeIdSheet', () => {
  it('reads rows under the header with sheet line numbers, skipping blank rows and title lines', () => {
    const { rows } = parseEmployeeIdSheet([
      ['Staff list, December'],
      ['Sr', 'Employee Name', 'Emp ID'],
      ['1', ' Ravi Rokade ', 1042],
      ['', '', ''],
      ['2', 'Yogesh Joshi', '1043.0'],
      ['3', 'No Id Person', ''],
    ])
    expect(rows).toEqual([
      { row: 3, name: 'Ravi Rokade', employeeId: '1042' },
      { row: 5, name: 'Yogesh Joshi', employeeId: '1043' },
      { row: 6, name: 'No Id Person', employeeId: '' },
    ])
  })
  it('throws a readable error when a column is missing', () => {
    expect(() => parseEmployeeIdSheet([['Name', 'Phone'], ['A', '1']])).toThrow(/Employee ID/)
    expect(() => parseEmployeeIdSheet([['Emp ID', 'Phone'], ['1', '1']])).toThrow(/Name/)
    expect(() => parseEmployeeIdSheet([])).toThrow()
  })
})

describe('template', () => {
  it('has Name and Employee ID headers', () => {
    const [file, csv] = EMPLOYEE_ID_TEMPLATE
    expect(file).toMatch(/\.csv$/)
    expect(csv.split('\n')[0]).toBe('Name,Employee ID')
    const parsed = parseEmployeeIdSheet(csv.trim().split('\n').map((l) => l.split(',')))
    expect(parsed.rows.length).toBeGreaterThan(0)
  })
})

describe('outcomeReason', () => {
  it('explains each outcome in plain words', () => {
    expect(
      outcomeReason({
        outcome: 'set',
        users: [
          { role: 'SURVEYOR', previous: null },
          { role: 'AREA_HEAD', previous: null },
        ],
      }),
    ).toBe('2 logins: Surveyor + Area head')
    expect(outcomeReason({ outcome: 'set', users: [{ role: 'TECHNICIAN', previous: 'EMP12' }] })).toBe('Technician · was EMP12')
    expect(outcomeReason({ outcome: 'taken', holder: 'Ravi Rokade' })).toBe('ID belongs to Ravi Rokade')
    expect(outcomeReason({ outcome: 'conflict' })).toBe('name appears twice with different IDs')
    expect(outcomeReason({ outcome: 'not_found' })).toBe('no user with this name')
    expect(outcomeReason({ outcome: 'unchanged' })).toBe('already set')
    expect(outcomeReason({ outcome: 'invalid', employeeId: '' })).toMatch(/blank/)
  })
})

describe('groupByOutcome', () => {
  it('groups rows in a fixed order, empty groups dropped', () => {
    const groups = groupByOutcome([
      { row: 2, outcome: 'not_found' },
      { row: 3, outcome: 'set' },
      { row: 4, outcome: 'set' },
    ])
    expect(groups.map((g) => [g.outcome, g.rows.length])).toEqual([
      ['set', 2],
      ['not_found', 1],
    ])
  })
})
