import { describe, it, expect } from 'vitest'
import { POWER_STATUS, materialsText, matchJob, gainText } from '../power-jobs'

// Admin Power jobs page (spec docs/superpowers/specs/2026-11-28-technicians-06-power-jobs-design.md).
const CAT = [
  { key: 'SPLITTER_1X8', label: 'Splitter 1×8', group: 'Splitter' },
  { key: 'CLOSURE_TIFFIN', label: 'Tiffin closure', group: 'Closure' },
]

describe('power job helpers', () => {
  it('status pills', () => {
    expect(POWER_STATUS.OPEN).toMatchObject({ text: 'Open', tone: 'warn' })
    expect(POWER_STATUS.DONE).toMatchObject({ text: 'Done', tone: 'ok' })
  })
  it('materials as text, from a list or a { key: qty } total', () => {
    expect(materialsText([{ key: 'SPLITTER_1X8', qty: 2 }], CAT)).toBe('2 × Splitter 1×8')
    expect(materialsText({ SPLITTER_1X8: 3, CLOSURE_TIFFIN: 1 }, CAT)).toBe('3 × Splitter 1×8, 1 × Tiffin closure')
    expect(materialsText([{ key: 'GONE', qty: 1 }], CAT)).toBe('1 × GONE')
    expect(materialsText([], CAT)).toBe('None')
    expect(materialsText(undefined, CAT)).toBe('None')
  })
  it('customer change', () => {
    expect(gainText(10, 14)).toBe('+4')
    expect(gainText(10, 8)).toBe('−2')
    expect(gainText(10, 10)).toBe('±0')
    expect(gainText(10, null)).toBe('')
  })
  it('search: building, zone, operator, person', () => {
    const j = { buildingName: 'Shanti Heights', zone: { name: 'North' }, operator: { name: 'Morya' }, createdBy: { name: 'Ravi' } }
    expect(matchJob(j, '')).toBe(true)
    expect(matchJob(j, 'shanti')).toBe(true)
    expect(matchJob(j, 'morya')).toBe(true)
    expect(matchJob(j, 'RAVI')).toBe(true)
    expect(matchJob(j, 'nope')).toBe(false)
  })
})
