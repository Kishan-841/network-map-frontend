import { describe, it, expect } from 'vitest'
import { causeLabel, causeTone, customersLine, durationText, updatedText } from '../network-alerts'

// Network alerts from the OLT portal (spec 2026-12-04-olt-network-alerts-design) — same rules as the staff app.
const NOW = new Date('2026-12-04T12:00:00Z')

describe('network alerts', () => {
  it('labels say what broke', () => {
    expect(causeLabel('fiber', 'pon_outage')).toBe('Probable fibre cut')
    expect(causeLabel('power', 'area_power')).toBe('Area power cut')
    expect(causeLabel('unknown', 'area_power')).toBe('Area power cut')
    expect(causeLabel('unknown', 'olt_outage')).toBe('OLT down')
    expect(causeLabel('unknown', 'uplink_outage')).toBe('Uplink down')
    expect(causeLabel('unknown', 'pon_outage')).toBe('PON down')
  })
  it('tones match StatusPill', () => {
    expect(['fiber', 'power', 'unknown'].map(causeTone)).toEqual(['bad', 'warn', 'muted'])
  })
  it('durations', () => {
    expect(durationText('2026-12-04T09:50:00Z', null, NOW)).toBe('2 h 10 m')
    expect(durationText('2026-12-04T11:15:00Z', null, NOW)).toBe('45 m')
    expect(durationText('2026-12-04T11:59:40Z', null, NOW)).toBe('<1 m')
    expect(durationText('2026-12-04T10:00:00Z', '2026-12-04T10:05:00Z', NOW)).toBe('5 m')
    expect(durationText('2026-11-01T12:00:00Z', null, NOW)).toBe('33 d')
    expect(durationText('2026-12-02T09:00:00Z', null, NOW)).toBe('2 d 3 h')
  })
  it('updated', () => {
    expect(updatedText(null, NOW)).toBe('Not updated yet')
    expect(updatedText('2026-12-04T11:59:30Z', NOW)).toBe('Updated just now')
    expect(updatedText('2026-12-04T11:55:00Z', NOW)).toBe('Updated 5 min ago')
    expect(updatedText('2026-12-04T09:00:00Z', NOW)).toBe('Updated 3 h ago')
  })
  it('customers line says the portal lists only some', () => {
    expect(customersLine({ customerCount: 34, matchedCustomers: 11 })).toBe('34 customers down · 11 found here')
    expect(customersLine({ customerCount: 1, matchedCustomers: 1 })).toBe('1 customer down')
    expect(customersLine({ customerCount: 0, matchedCustomers: 0 })).toBe('No customers listed')
  })
})
