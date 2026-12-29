import { describe, it, expect } from 'vitest'
import { PROBLEM_TEXT, STATE_TEXT, bucketOf, hoursBetween, istTime, monthGrid, monthTally, shiftMonth, stateTone } from '../attendance'

// Admin Attendance page helpers (spec docs/superpowers/specs/2026-11-27-technicians-02-attendance-design.md).
describe('attendance helpers', () => {
  it('names every state the API sends, and says what to do about each problem', () => {
    for (const st of ['PRESENT', 'LATE', 'LEFT_EARLY', 'HALF_DAY', 'WORKING', 'NOT_STARTED', 'NOT_ENDED', 'ABSENT', 'LEAVE', 'LEAVE_REQUESTED', 'OFF', 'OFF_REQUESTED', 'HOLIDAY', 'OTHER']) expect(STATE_TEXT[st], st).toBeTruthy()
    for (const p of ['NO_ID', 'NOT_SYNCED', 'NOT_IN_HRMS', 'LEFT']) {
      expect(STATE_TEXT[p], p).toBeTruthy()
      expect(PROBLEM_TEXT[p], p).toBeTruthy()
      expect(bucketOf(p)).toBe('fix')
    }
  })
  it('month grid is Monday-first', () => {
    const g = monthGrid('2026-11')
    expect(g[0]).toEqual([null, null, null, null, null, null, '2026-11-01'])
    expect(g.flat().filter(Boolean)).toHaveLength(30)
  })
  it('month and time helpers', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(istTime('2026-11-27T04:20:00.000Z')).toBe('09:50')
    expect(istTime(null)).toBe('—')
  })
})

describe('day view summary', () => {
  it('each state counts towards one card', () => {
    const cards = { present: ['PRESENT', 'LEFT_EARLY', 'NOT_ENDED'], late: ['LATE', 'HALF_DAY'], working: ['WORKING'], notStarted: ['NOT_STARTED'], absent: ['ABSENT'], leave: ['LEAVE', 'LEAVE_REQUESTED'], off: ['OFF', 'OFF_REQUESTED', 'HOLIDAY'], other: ['OTHER', 'NONE'] }
    for (const [card, states] of Object.entries(cards)) for (const st of states) expect(bucketOf(st), st).toBe(card)
  })
  it('tones and hours', () => {
    expect(stateTone('ABSENT')).toBe('bad')
    expect(stateTone('LEAVE_REQUESTED')).toBe('warn')
    expect(stateTone('WORKING')).toBe('info')
    expect(stateTone('LEAVE')).toBe('muted')
    expect(hoursBetween('2026-11-27T04:00:00Z', '2026-11-27T12:45:00Z')).toBe('8h 45m')
    expect(hoursBetween('2026-11-27T04:00:00Z', null)).toBe(null)
  })
  it('a month in four numbers; a half day is not a present day', () => {
    const days = ['PRESENT', 'LATE', 'WORKING', 'HALF_DAY', 'ABSENT', 'LEAVE', 'LEAVE_REQUESTED', 'OFF', 'NONE'].map((state) => ({ state }))
    expect(monthTally(days)).toEqual({ present: 3, halfDay: 1, absent: 1, leave: 1 })
    expect(monthTally(null)).toEqual({ present: 0, halfDay: 0, absent: 0, leave: 0 })
  })
})
