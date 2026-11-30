'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { IconClose, IconSearch } from '@/components/ui/icons'

/**
 * Pick one technician by typing their name (Team on map, 30 Nov 2026). Focus opens the list,
 * typing filters it, picking closes it; × clears back to "All technicians".
 * Each option: { id, name, hint } — the hint is "last seen 12 min ago".
 */
export function PersonSearchSelect({ people, value, onChange, id = 'person-search', placeholder = 'Search technician…' }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const wrap = useRef(null)
  const selected = people.find((p) => p.id === value) ?? null

  useEffect(() => {
    const close = (e) => !wrap.current?.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? people.filter((p) => p.name.toLowerCase().includes(q)) : people
  }, [people, query])

  const pick = (p) => {
    onChange(p?.id ?? null)
    setQuery('')
    setOpen(false)
  }

  return (
    <div ref={wrap} className="relative">
      <IconSearch className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
      <input
        id={id}
        value={open ? query : (selected?.name ?? '')}
        placeholder={selected ? selected.name : placeholder}
        autoComplete="off"
        onFocus={() => {
          setQuery('')
          setOpen(true)
        }}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && matches[0]) pick(matches[0])
          if (e.key === 'Escape') setOpen(false)
        }}
        className="h-12 w-full rounded-btn border border-line bg-card pl-11 pr-10 text-[15px] outline-none transition-colors focus:border-fiber"
        aria-label="Technician"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
      />
      {selected ? (
        <button type="button" onClick={() => pick(null)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-faint hover:text-ink" aria-label="Clear — show all technicians">
          <IconClose className="h-4 w-4" />
        </button>
      ) : null}
      {open ? (
        <ul id={`${id}-list`} className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-btn border border-line bg-card py-1 shadow-lift" role="listbox">
          {matches.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted">No technician matches “{query.trim()}”.</li>
          ) : (
            matches.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={p.id === value}
                  onClick={() => pick(p)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-line/40 ${p.id === value ? 'bg-fiber-tint/40 font-medium' : ''}`}
                >
                  <span className="truncate">{p.name}</span>
                  {p.hint ? <span className={`shrink-0 text-xs ${p.stale ? 'text-bad' : 'text-muted'}`}>{p.hint}</span> : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  )
}
