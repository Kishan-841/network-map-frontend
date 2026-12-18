import { describe, expect, it } from 'vitest'
import { matchBuildings, MIN_SEARCH_CHARS, parseLatLng, searchPinFrom } from '../map-search'

const b = (id, buildingName, formattedAddress, zone) => ({
  id,
  buildingName,
  formattedAddress,
  zone: zone ? { name: zone } : null,
})

const BUILDINGS = [
  b('1', 'Tower B', 'Kothrud, Pune', 'Kothrud'),
  b('2', 'Sunrise Heights', 'Baner Road, Pune', 'Baner'),
  b('3', 'Apna Bazar', 'Wakad', null),
  b('4', 'Tower A', 'Kothrud, Pune', 'Kothrud'),
]

describe('matchBuildings', () => {
  it('matches name, address and zone, every word in any order', () => {
    expect(matchBuildings(BUILDINGS, 'kothrud tower').map((x) => x.id)).toEqual(['1', '4'])
    expect(matchBuildings(BUILDINGS, 'BANER').map((x) => x.id)).toEqual(['2'])
    expect(matchBuildings(BUILDINGS, 'wakad').map((x) => x.id)).toEqual(['3'])
  })

  it('needs the same minimum as the place search', () => {
    expect(MIN_SEARCH_CHARS).toBe(3)
    expect(matchBuildings(BUILDINGS, 'to')).toEqual([])
    expect(matchBuildings(BUILDINGS, '   ')).toEqual([])
  })

  it('caps the list and tolerates missing input', () => {
    expect(matchBuildings(BUILDINGS, 'pune', 2)).toHaveLength(2)
    expect(matchBuildings(undefined, 'pune')).toEqual([])
    expect(matchBuildings(BUILDINGS, null)).toEqual([])
  })
})

describe('searchPinFrom', () => {
  it('builds a pin from a picked place', () => {
    expect(
      searchPinFrom({ primaryText: 'Shaniwar Wada', secondaryText: 'Pune' }, { latitude: 18.5195, longitude: 73.8553 }),
    ).toEqual({ latitude: 18.5195, longitude: 73.8553, label: 'Shaniwar Wada, Pune' })
  })

  it('refuses a place without usable coordinates', () => {
    expect(searchPinFrom({ primaryText: 'X' }, { latitude: null, longitude: 73 })).toBeNull()
    expect(searchPinFrom({ primaryText: 'X' }, { latitude: Number.NaN, longitude: 73 })).toBeNull()
    expect(searchPinFrom({ primaryText: 'X' }, null)).toBeNull()
  })
})

describe('parseLatLng', () => {
  const P = { latitude: 18.5204, longitude: 73.8567 }

  it.each(['18.5204, 73.8567', '18.5204 73.8567', '18.5204,73.8567', '  18.5204 ,  73.8567  ', '18.5204,   73.8567'])(
    'accepts %j',
    (text) => expect(parseLatLng(text)).toEqual(P),
  )

  it('accepts negative and signed numbers', () => {
    expect(parseLatLng('-33.8688, 151.2093')).toEqual({ latitude: -33.8688, longitude: 151.2093 })
    expect(parseLatLng('+18.5, -73.8')).toEqual({ latitude: 18.5, longitude: -73.8 })
  })

  it('accepts a Google-Maps style paste with degrees and N/S/E/W', () => {
    expect(parseLatLng('18.5204° N, 73.8567° E')).toEqual(P)
    expect(parseLatLng('18.5204°N 73.8567°E')).toEqual(P)
    expect(parseLatLng('33.8688° S, 151.2093° E')).toEqual({ latitude: -33.8688, longitude: 151.2093 })
    expect(parseLatLng('18.5204° N, 73.8567° W')).toEqual({ latitude: 18.5204, longitude: -73.8567 })
    expect(parseLatLng('18.5204 n, 73.8567 w')).toEqual({ latitude: 18.5204, longitude: -73.8567 })
  })

  it('accepts the exact limits', () => {
    expect(parseLatLng('90, 180')).toEqual({ latitude: 90, longitude: 180 })
    expect(parseLatLng('-90, -180')).toEqual({ latitude: -90, longitude: -180 })
  })

  it.each(['91, 73.8', '-90.5, 10', '18.5, 181', '18.5, -180.1', '200 300'])('rejects out of range %j', (text) =>
    expect(parseLatLng(text)).toBeNull(),
  )

  it.each(['18.5204', '18.5204, 73.8567, 5', '1 2 3', 'Kothrud, Pune', 'Tower 12 34 B', '', '   ', ',', '18.5204,', 'abc, def'])(
    'rejects %j',
    (text) => expect(parseLatLng(text)).toBeNull(),
  )

  it('rejects the wrong hemisphere letter for the axis and non-strings', () => {
    expect(parseLatLng('18.5204° E, 73.8567° N')).toBeNull()
    expect(parseLatLng(null)).toBeNull()
    expect(parseLatLng(undefined)).toBeNull()
  })
})
