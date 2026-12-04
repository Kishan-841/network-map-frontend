'use client'

import { useEffect, useRef } from 'react'
import { loadGoogleMaps } from '@/lib/google-maps-loader'

/**
 * One network alert on a map: each building with customers down is a red circle showing how many; the POP is a
 * blue square. Click a building → onPick(id). Nothing to place → the caller shows no map.
 */
export default function AlertMap({ buildings, pop, onPick, className = 'h-64' }) {
  const box = useRef(null)
  useEffect(() => {
    let cancelled = false
    const drawn = []
    loadGoogleMaps().then(({ Map }) => {
      if (cancelled || !box.current) return
      const g = window.google.maps
      const map = new Map(box.current, { center: { lat: 18.52, lng: 73.85 }, zoom: 15, disableDefaultUI: true, zoomControl: true, gestureHandling: 'cooperative', clickableIcons: false })
      const bounds = new g.LatLngBounds()
      for (const b of buildings) {
        const position = { lat: b.lat, lng: b.lng }
        const m = new g.Marker({
          map,
          position,
          title: `${b.name} — ${b.count} down`,
          label: { text: String(b.count), color: '#ffffff', fontSize: '11px', fontWeight: '700' },
          icon: { path: g.SymbolPath.CIRCLE, scale: 12, fillColor: '#dc2626', fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 2 },
        })
        m.addListener('click', () => onPick?.(b.id))
        drawn.push(m)
        bounds.extend(position)
      }
      if (pop) {
        const position = { lat: pop.lat, lng: pop.lng }
        drawn.push(
          new g.Marker({
            map,
            position,
            title: `POP ${pop.name}`,
            zIndex: 5,
            icon: { path: 'M -8,-8 8,-8 8,8 -8,8 z', fillColor: '#2563eb', fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 2, scale: 1 },
          }),
        )
        bounds.extend(position)
      }
      // One place alone has no size: show its streets rather than fitting to a point.
      if (buildings.length + (pop ? 1 : 0) === 1) map.setCenter(bounds.getCenter())
      else map.fitBounds(bounds, 48)
    })
    return () => {
      cancelled = true
      for (const d of drawn) d.setMap(null)
    }
  }, [buildings, pop, onPick])

  return <div ref={box} className={`w-full overflow-hidden rounded-card ${className}`} role="img" aria-label="Map of the buildings down and the POP" />
}
