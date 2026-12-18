import { filterRows } from './client-table'

/**
 * The map's one search box: Google places AND our own buildings. Pure, so
 * vitest can load it without the map or the Places SDK.
 */

/** Below this, neither list is searched — Places bills per request. */
export const MIN_SEARCH_CHARS = 3
export const MAX_BUILDING_RESULTS = 5

/**
 * Our buildings matching what was typed: name, address or zone, every word in
 * any order (the same fields the old filter box searched).
 */
export function matchBuildings(buildings, query, limit = MAX_BUILDING_RESULTS) {
  const text = String(query ?? '').trim()
  if (text.length < MIN_SEARCH_CHARS || !Array.isArray(buildings)) return []
  return filterRows(buildings, text, (b) => [b.buildingName, b.formattedAddress, b.zone?.name]).slice(0, limit)
}

/**
 * The red pin for a picked place, or null when the place has no usable
 * coordinates (a pin at 0,0 or NaN would be worse than no pin).
 */
export function searchPinFrom(prediction, coords) {
  const latitude = Number(coords?.latitude)
  const longitude = Number(coords?.longitude)
  if (coords?.latitude == null || coords?.longitude == null) return null
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  const label = [prediction?.primaryText, prediction?.secondaryText].filter(Boolean).join(', ')
  return { latitude, longitude, label }
}

const NUM = '[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)'
const COORD_PAIR = new RegExp(
  `^(${NUM})\\s*°?\\s*([NS])?(?:\\s*,\\s*|\\s+)(${NUM})\\s*°?\\s*([EW])?$`,
  'i',
)

/**
 * A typed "lat, long" pair → `{ latitude, longitude }`, or null when the text
 * is anything else. Accepts a comma and/or spaces between the numbers and a
 * Google-Maps paste like `18.5204° N, 73.8567° E` (S and W flip the sign).
 * Order is always latitude first; out-of-range values are rejected.
 */
export function parseLatLng(text) {
  if (typeof text !== 'string') return null
  const m = COORD_PAIR.exec(text.trim())
  if (!m) return null
  let latitude = Number(m[1])
  let longitude = Number(m[3])
  if (m[2]?.toUpperCase() === 'S') latitude = -Math.abs(latitude)
  if (m[4]?.toUpperCase() === 'W') longitude = -Math.abs(longitude)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { latitude, longitude }
}
