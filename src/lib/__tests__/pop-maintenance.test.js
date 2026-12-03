import { describe, it, expect } from 'vitest'
import { MAINTENANCE_ITEMS, MAINTENANCE_STATUS, canDecide } from '../pop-maintenance'

// Admin POP maintenance page (spec docs/superpowers/specs/2026-11-27-technicians-03-pop-maintenance-design.md).
describe('POP maintenance helpers', () => {
  it("the owner's items in order", () => {
    expect(MAINTENANCE_ITEMS.map((i) => i.key)).toEqual(['RACK', 'SWITCH', 'MIKROTIK', 'OLT', 'FMS', 'PATCH_CORD_LABELS', 'CASSETTE_SPLITTER'])
  })
  it('status chips', () => {
    expect(MAINTENANCE_STATUS.SUBMITTED.text).toBe('Waiting for approval')
    expect(MAINTENANCE_STATUS.APPROVED.chip).toContain('ok')
    expect(MAINTENANCE_STATUS.REJECTED.chip).toContain('bad')
  })
  it('approve from submitted or rejected; reject only from submitted', () => {
    expect(canDecide('SUBMITTED')).toEqual({ approve: true, reject: true })
    expect(canDecide('REJECTED')).toEqual({ approve: true, reject: false })
    expect(canDecide('DRAFT')).toEqual({ approve: false, reject: false })
    expect(canDecide('APPROVED')).toEqual({ approve: false, reject: false })
  })
})

describe('slotPhotos (up to 3 per item and phase since 3 Dec 2026)', () => {
  it('every photo of that item and phase, in the server order', async () => {
    const { slotPhotos } = await import('../pop-maintenance')
    const photos = [
      { id: 'a', item: 'RACK', phase: 'BEFORE' },
      { id: 'b', item: 'RACK', phase: 'AFTER' },
      { id: 'c', item: 'RACK', phase: 'BEFORE' },
    ]
    expect(slotPhotos(photos, 'RACK', 'BEFORE').map((p) => p.id)).toEqual(['a', 'c'])
    expect(slotPhotos(photos, 'FMS', 'AFTER')).toEqual([])
    expect(slotPhotos(undefined, 'RACK', 'BEFORE')).toEqual([])
  })
})
