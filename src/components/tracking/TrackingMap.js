'use client'

import { useEffect, useRef, useState } from 'react'
import { loadGoogleMaps } from '@/lib/google-maps-loader'
import { agoText, isStale, pillSvg } from '@/lib/tracking-view'

const DEFAULT_CENTER = { lat: 18.52, lng: 73.85 }

/**
 * The Team map (part 7): `rows` → each technician's last point as a "Ravi · 12 min" pin (red when
 * nothing came in for 30 min; click → onPick). `places` → one technician's day: numbered places
 * (repeated readings at one spot are one place) joined by a dashed line; `focus` highlights one.
 */
/** `fitKey`: the map zooms to the points only when this changes (not on every minute's refresh). */
export default function TrackingMap({ rows, places, focus = null, onPick, now, fitKey, className = 'h-[480px]' }) {
  const box = useRef(null)
  const map = useRef(null)
  const drawn = useRef([])
  const fitted = useRef(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadGoogleMaps().then(({ Map }) => {
      if (cancelled || map.current) return
      map.current = new Map(box.current, { center: DEFAULT_CENTER, zoom: 12, disableDefaultUI: true, zoomControl: true, gestureHandling: 'greedy', clickableIcons: false })
      setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    const g = window.google.maps
    for (const d of drawn.current) d.setMap(null)
    drawn.current = []
    const bounds = new g.LatLngBounds()
    let any = false

    if (places) {
      const path = places.map((p) => ({ lat: p.latitude, lng: p.longitude }))
      drawn.current.push(
        new g.Polyline({
          map: map.current,
          path,
          strokeOpacity: 0,
          icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#2563eb', strokeWeight: 3, scale: 3 }, offset: '0', repeat: '14px' }],
        }),
      )
      places.forEach((p, i) => {
        const last = i === places.length - 1
        const big = focus === i
        drawn.current.push(
          new g.Marker({
            map: map.current,
            position: path[i],
            zIndex: big ? 10 : 2,
            label: { text: String(i + 1), color: last ? '#11140F' : '#ffffff', fontSize: '11px', fontWeight: '700' },
            icon: { path: g.SymbolPath.CIRCLE, scale: big ? 15 : 11, fillColor: last ? '#A3F000' : '#2563eb', fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 2 },
            title: `Place ${i + 1}`,
          }),
        )
        bounds.extend(path[i])
        any = true
      })
    } else if (rows) {
      for (const r of rows) {
        if (!r.last) continue
        const pos = { lat: r.last.latitude, lng: r.last.longitude }
        const url = pillSvg(r.user.name.split(' ')[0], agoText(r.last.at, now).replace(' ago', ''), isStale(r.last.at, now))
        const m = new g.Marker({ map: map.current, position: pos, icon: { url, anchor: new g.Point(0, 0) }, title: `${r.user.name} — last seen ${agoText(r.last.at, now)}` })
        // Anchor the dot (bottom-centre of the pill image) on the point once the image size is known.
        const img = new Image()
        img.onload = () => m.setIcon({ url, anchor: new g.Point(img.width / 2, 36) })
        img.src = url
        m.addListener('click', () => onPick?.(r.user.id))
        drawn.current.push(m)
        bounds.extend(pos)
        any = true
      }
    }
    if (any && fitted.current !== fitKey) {
      fitted.current = fitKey
      map.current.fitBounds(bounds, 60)
      window.google.maps.event.addListenerOnce(map.current, 'idle', () => {
        if (map.current.getZoom() > 17) map.current.setZoom(17)
      })
    }
  }, [ready, rows, places, focus, onPick, now, fitKey])

  return <div ref={box} className={`w-full overflow-hidden rounded-card bg-line/40 ${className}`} />
}
