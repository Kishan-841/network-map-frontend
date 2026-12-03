import { describe, it, expect } from 'vitest'
import { CUT_STATUS, cutActions, matchCut } from '../fiber-cuts'

// Admin Fibre cuts page (spec docs/superpowers/specs/2026-11-27-technicians-04-fibre-cuts-design.md).
describe('fibre cut helpers', () => {
  it('status chips', () => {
    expect(CUT_STATUS.REPORTED.text).toBe('Waiting for approval')
    expect(CUT_STATUS.APPROVED.tone).toBe('info')
    expect(CUT_STATUS.CLOSED.chip).toContain('ok')
    expect(CUT_STATUS.REJECTED.chip).toContain('bad')
  })
  it('approve from reported or rejected; reject only reported', () => {
    expect(cutActions('REPORTED')).toEqual({ approve: true, reject: true })
    expect(cutActions('REJECTED')).toEqual({ approve: true, reject: false })
    expect(cutActions('APPROVED')).toEqual({ approve: false, reject: false })
  })
  it('search matches route, zone, operator and reporter', () => {
    const c = { routeName: 'Kohinoor route', zone: { name: 'MORYA' }, operator: { name: 'Thergaon' }, createdBy: { name: 'Test Technician' } }
    expect(matchCut(c, 'kohi')).toBe(true)
    expect(matchCut(c, 'thergaon')).toBe(true)
    expect(matchCut(c, 'technician')).toBe(true)
    expect(matchCut(c, 'zzz')).toBe(false)
    expect(matchCut(c, '  ')).toBe(true)
  })
})

describe('fibre IDs (owner, 3 Dec 2026)', () => {
  it('search finds a cut by the cut or the new fibre ID', async () => {
    const { matchCut } = await import('../fiber-cuts')
    const c = { routeName: 'Link A', cutFiberLabel: 'F-ABC-0042', repairFiberLabel: 'F-NEW-0007' }
    expect(matchCut(c, 'abc-0042')).toBe(true)
    expect(matchCut(c, 'new-0007')).toBe(true)
    expect(matchCut(c, 'zzz')).toBe(false)
  })
  it('an approved cut waits for the repair, not just a photo', async () => {
    const { CUT_STATUS } = await import('../fiber-cuts')
    expect(CUT_STATUS.APPROVED.text).toBe('Waiting for the repair')
  })
})
