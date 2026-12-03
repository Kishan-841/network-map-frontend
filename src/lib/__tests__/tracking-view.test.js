import { describe, it, expect } from 'vitest'
import { agoText, isStale, kmText, timeline, pillSvg } from '../tracking-view'

// Web Team map (part 7C web, 30 Nov 2026) — same rules as the staff app's lib/trackingView.
const now = new Date('2026-11-30T08:00:00Z')
const ago = (min) => new Date(now.getTime() - min * 60_000).toISOString()
describe('tracking view (web)', () => {
  it('"__ minutes ago" and stale after 30 minutes', () => {
    expect(agoText(ago(12), now)).toBe('12 min ago')
    expect(agoText(ago(80), now)).toBe('1 h 20 min ago')
    expect(agoText(null, now)).toBe('no location yet')
    expect(isStale(ago(31), now)).toBe(true)
    expect(isStale(ago(5), now)).toBe(false)
  })
  it('km', () => {
    expect(kmText(850)).toBe('0.9 km')
    expect(kmText(0)).toBe('0 km')
  })
  it('timeline: places and gaps in time order, IST times', () => {
    const t = timeline(
      [
        { latitude: 1, longitude: 1, from: '2026-11-30T04:00:00Z', to: '2026-11-30T05:00:00Z', count: 5 },
        { latitude: 2, longitude: 2, from: '2026-11-30T06:00:00Z', to: '2026-11-30T06:00:00Z', count: 1 },
      ],
      [{ from: '2026-11-30T05:00:00Z', to: '2026-11-30T06:00:00Z', reason: 'NO_LOCATION' }],
    )
    expect(t.map((x) => x.title)).toEqual(['Place 1 · 09:30–10:30', 'No location 10:30–11:30', 'Place 2 · 11:30'])
  })
  it('a map pin with the name and the age, escaped', () => {
    const svg = decodeURIComponent(pillSvg('Ravi <b>', '12 min', true).split(',')[1])
    expect(svg).toContain('Ravi &lt;b&gt; · 12 min')
    expect(svg).toContain('#DC2626')
  })
})
