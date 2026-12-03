import { describe, it, expect } from 'vitest'
import { teamIndex } from '../area-heads'

// Users page: a technician's area head, an area head's team (owner, 30 Nov 2026).
describe('teamIndex', () => {
  const users = [
    { id: 'h1', name: 'Ravi', role: 'AREA_HEAD' },
    { id: 'h2', name: 'Asha', role: 'AREA_HEAD' },
    { id: 't1', name: 'Zed', role: 'TECHNICIAN', managerId: 'h1' },
    { id: 't2', name: 'Amit', role: 'TECHNICIAN', managerId: 'h1' },
    { id: 't3', name: 'Lost', role: 'TECHNICIAN', managerId: 'gone' },
    { id: 's1', name: 'Surveyor', role: 'SURVEYOR', managerId: 'h1' },
  ]
  const idx = teamIndex(users)
  it("a technician's area head; none for others or a missing head", () => {
    expect(idx.headOf('t1')).toEqual({ id: 'h1', name: 'Ravi', role: 'AREA_HEAD' })
    expect(idx.headOf('t3')).toBeNull()
    expect(idx.headOf('s1')).toBeNull()
  })
  it("an area head's technicians, by name; only technicians count", () => {
    expect(idx.teamOf('h1').map((u) => u.id)).toEqual(['t2', 't1'])
    expect(idx.teamOf('h2')).toEqual([])
  })
  it('area heads by name, for the filter', () => {
    expect(idx.areaHeads.map((u) => u.name)).toEqual(['Asha', 'Ravi'])
  })
  it('copes with no directory yet', () => {
    expect(teamIndex(null).teamOf('h1')).toEqual([])
  })
})
