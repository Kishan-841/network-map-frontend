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

describe('who fixed it + several photos (21 Dec 2026)', () => {
  it('photo lists come from the arrays', async () => {
    const { cutPhotos } = await import('../fiber-cuts')
    const c = { beforePhotoUrls: ['b1', 'b2'], afterPhotoUrls: ['a1'], beforePhotoUrl: 'b1', afterPhotoUrl: 'a1' }
    expect(cutPhotos(c)).toEqual({ before: ['b1', 'b2'], after: ['a1'] })
  })
  it('an older server without arrays falls back to the single photos, skipping nulls', async () => {
    const { cutPhotos } = await import('../fiber-cuts')
    expect(cutPhotos({ beforePhotoUrl: 'b1', afterPhotoUrl: null })).toEqual({ before: ['b1'], after: [] })
    expect(cutPhotos({})).toEqual({ before: [], after: [] })
  })
  it('an empty array still falls back to the single photo', async () => {
    const { cutPhotos } = await import('../fiber-cuts')
    expect(cutPhotos({ beforePhotoUrls: [], beforePhotoUrl: 'b1', afterPhotoUrls: [] })).toEqual({ before: ['b1'], after: [] })
  })
  it('phone shown as 98220 12345', async () => {
    const { phoneDisplay } = await import('../fiber-cuts')
    expect(phoneDisplay('9822012345')).toBe('98220 12345')
    expect(phoneDisplay('+91 98220-12345')).toBe('98220 12345')
    expect(phoneDisplay('12345')).toBe('12345')
    expect(phoneDisplay(null)).toBe('')
  })
  it('fixed by: our team, vendor with name + phone, or nothing', async () => {
    const { fixedByInfo } = await import('../fiber-cuts')
    expect(fixedByInfo({ status: 'CLOSED', fixedBy: 'OWN_TEAM' })).toEqual({ label: 'Fixed by', text: 'Our team' })
    expect(fixedByInfo({ status: 'REPORTED', fixedBy: 'VENDOR', vendorName: 'Shree Cables', vendorPhone: '9822012345', vendorWorkers: 3 })).toEqual({
      label: 'To be fixed by',
      text: 'Vendor — Shree Cables',
      phone: '98220 12345',
      tel: 'tel:+919822012345',
      workers: 3,
    })
    expect(fixedByInfo({ status: 'CLOSED', fixedBy: 'VENDOR', vendorName: 'X' })).toEqual({ label: 'Fixed by', text: 'Vendor — X' })
    expect(fixedByInfo({ fixedBy: null })).toBe(null)
    expect(fixedByInfo({})).toBe(null)
  })
})
