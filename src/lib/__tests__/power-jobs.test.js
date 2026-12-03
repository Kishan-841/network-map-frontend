import { describe, it, expect } from 'vitest'
import { POWER_STATUS, materialsText, matchJob, gainText, groupMaterials } from '../power-jobs'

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

describe('groupMaterials', () => {
  const cat = [
    { key: 'C1', label: 'Jumbo closure', short: 'Jumbo', group: 'Closure' },
    { key: 'S1', label: 'Splitter S1 1:8', short: 'S1 1:8', group: 'Splitter' },
    { key: 'F1', label: 'Fibre in · Main SF · 4F', short: 'Main SF · 4F', group: 'Fibre in' },
    { key: 'S2', label: 'Splitter S2 1:4', short: 'S2 1:4', group: 'Splitter' },
  ]
  it('groups a { key: qty } total by type, in catalogue order, with plural titles', () => {
    expect(groupMaterials({ S2: 1, F1: 2, C1: 1, S1: 3 }, cat)).toEqual([
      { group: 'Closure', title: 'Closures', items: [{ key: 'C1', label: 'Jumbo', qty: 1 }] },
      { group: 'Splitter', title: 'Splitters', items: [{ key: 'S1', label: 'S1 1:8', qty: 3 }, { key: 'S2', label: 'S2 1:4', qty: 1 }] },
      { group: 'Fibre in', title: 'Fibre in', items: [{ key: 'F1', label: 'Main SF · 4F', qty: 2 }] },
    ])
  })
  it('works on a list too; unknown keys land under Other; empty gives nothing', () => {
    expect(groupMaterials([{ key: 'OLD', qty: 1 }], cat)).toEqual([{ group: 'Other', title: 'Other', items: [{ key: 'OLD', label: 'OLD', qty: 1 }] }])
    expect(groupMaterials({}, cat)).toEqual([])
  })
})
