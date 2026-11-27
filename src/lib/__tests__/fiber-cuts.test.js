import { describe, it, expect } from 'vitest'
import { CUT_STATUS, cutActions } from '../fiber-cuts'

// Admin Fibre cuts page (spec docs/superpowers/specs/2026-11-27-technicians-04-fibre-cuts-design.md).
describe('fibre cut helpers', () => {
  it('status chips', () => {
    expect(CUT_STATUS.REPORTED.text).toBe('Waiting for approval')
    expect(CUT_STATUS.CLOSED.chip).toContain('ok')
    expect(CUT_STATUS.REJECTED.chip).toContain('bad')
  })
  it('approve from reported or rejected; reject only reported', () => {
    expect(cutActions('REPORTED')).toEqual({ approve: true, reject: true })
    expect(cutActions('REJECTED')).toEqual({ approve: true, reject: false })
    expect(cutActions('APPROVED')).toEqual({ approve: false, reject: false })
  })
})
