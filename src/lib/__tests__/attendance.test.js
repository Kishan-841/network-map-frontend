import { describe, it, expect } from 'vitest'
import { STATE_TEXT, STATE_CHIP, monthGrid, shiftMonth, istTime, mapsLink, WEEKDAY_NAMES } from '../attendance'

// Admin Attendance page helpers (spec docs/superpowers/specs/2026-11-27-technicians-02-attendance-design.md).
describe('attendance helpers', () => {
  it('names and colours every day state', () => {
    for (const s of ['PRESENT', 'LATE', 'LEFT_EARLY', 'WORKING', 'NOT_STARTED', 'NOT_ENDED', 'ABSENT', 'OFF', 'HOLIDAY', 'MARKED_PRESENT', 'MARKED_ABSENT']) {
      expect(STATE_TEXT[s], s).toBeTruthy()
      expect(STATE_CHIP[s], s).toMatch(/^bg-/)
    }
    expect(STATE_CHIP.ABSENT).toContain('bad')
    expect(STATE_CHIP.PRESENT).toContain('ok')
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
    expect(mapsLink(18.5, 73.8)).toBe('https://www.google.com/maps?q=18.5,73.8')
    expect(mapsLink(null, 73.8)).toBe(null)
    expect(WEEKDAY_NAMES[0]).toBe('Sunday')
  })
})

describe('day view summary', () => {
  it('each state counts towards one card', async () => {
    const { bucketOf } = await import('../attendance')
    expect(bucketOf('PRESENT')).toBe('present')
    expect(bucketOf('MARKED_PRESENT')).toBe('present')
    expect(bucketOf('LEFT_EARLY')).toBe('present')
    expect(bucketOf('LATE')).toBe('late')
    expect(bucketOf('WORKING')).toBe('working')
    expect(bucketOf('NOT_STARTED')).toBe('notStarted')
    expect(bucketOf('ABSENT')).toBe('absent')
    expect(bucketOf('MARKED_ABSENT')).toBe('absent')
    expect(bucketOf('NOT_ENDED')).toBe('present')
    expect(bucketOf('OFF')).toBe('off')
    expect(bucketOf('HOLIDAY')).toBe('off')
  })
  it('tones and hours', async () => {
    const { stateTone, hoursBetween } = await import('../attendance')
    expect(stateTone('ABSENT')).toBe('bad')
    expect(stateTone('LATE')).toBe('warn')
    expect(stateTone('WORKING')).toBe('info')
    expect(hoursBetween('2026-11-27T04:00:00Z', '2026-11-27T12:45:00Z')).toBe('8h 45m')
    expect(hoursBetween('2026-11-27T04:00:00Z', null)).toBe(null)
  })
})
