import { describe, it, expect } from 'vitest'
import { todayAttendance, ATTENDANCE_GROUPS } from '../field-today'

// Web Today page (owner, 30 Nov 2026): who is working, late, done, not in yet — field team or sales.
const row = (id, role, extra) => ({ user: { id, name: id, role }, state: 'NOT_STARTED', late: false, startedAt: null, endedAt: null, ...extra })
describe('todayAttendance', () => {
  const rows = [
    row('t1', 'TECHNICIAN', { state: 'WORKING', startedAt: 'x' }),
    row('t2', 'TECHNICIAN', { state: 'WORKING', startedAt: 'x', late: true }),
    row('h1', 'AREA_HEAD', { state: 'PRESENT', startedAt: 'x', endedAt: 'y' }),
    row('t3', 'TECHNICIAN'),
    row('t4', 'TECHNICIAN', { state: 'OFF' }),
    row('s1', 'SALES_EXECUTIVE', { state: 'WORKING', startedAt: 'x' }),
    row('l1', 'TEAM_LEADER'),
  ]
  it('field team: counts and who has not started', () => {
    const f = todayAttendance(rows, 'field')
    expect(f).toMatchObject({ total: 5, working: 2, late: 1, ended: 1, off: 1 })
    expect(f.notStarted.map((u) => u.id)).toEqual(['t3'])
  })
  it('sales: executives and team leaders', () => {
    const s = todayAttendance(rows, 'sales')
    expect(s).toMatchObject({ total: 2, working: 1, late: 0, ended: 0 })
    expect(s.notStarted.map((u) => u.id)).toEqual(['l1'])
  })
  it('leave is not "not punched in", and an unknown day is counted apart', () => {
    const f = todayAttendance([row('a', 'TECHNICIAN', { state: 'LEAVE' }), row('b', 'TECHNICIAN', { state: 'LEAVE_REQUESTED' }), row('c', 'TECHNICIAN', { state: 'NO_ID', problem: 'NO_ID' })], 'field')
    expect(f).toMatchObject({ total: 3, off: 2, unknown: 1, notStarted: [] })
  })
  it('the two groups', () => {
    expect(ATTENDANCE_GROUPS.map((g) => g.key)).toEqual(['field', 'sales'])
  })
})
