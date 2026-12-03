'use client'

import { useEffect } from 'react'
import { IconClose, IconImage, IconPin } from '@/components/ui/icons'

/**
 * Shared pieces for the field-team admin pages — Attendance, POP maintenance, Fibre cuts
 * (Design.md: cards, status pills with a dot, skeletons, icon empty states, drawer).
 */

/** Tones from the approved palette (globals.css tokens). */
export const TONES = {
  ok: { tint: 'bg-ok-tint text-ok', dot: 'bg-ok' },
  warn: { tint: 'bg-warn-tint text-warn', dot: 'bg-warn' },
  bad: { tint: 'bg-bad-tint text-bad', dot: 'bg-bad' },
  info: { tint: 'bg-fiber-tint text-fiber', dot: 'bg-fiber' },
  muted: { tint: 'bg-line/60 text-muted', dot: 'bg-faint' },
}

/** A count that is also a filter: tap to show only those rows. */
export function SummaryTile({ icon: Icon, tone = 'muted', label, value, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-3 rounded-card bg-card p-4 text-left shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-fiber ${
        active ? 'ring-2 ring-fiber' : ''
      }`}
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${TONES[tone].tint}`}>
        <Icon className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-bold tabular-nums leading-tight tracking-tight">{value ?? '—'}</span>
        <span className="block truncate text-sm text-muted">{label}</span>
      </span>
    </button>
  )
}

export function StatusPill({ tone = 'muted', children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${TONES[tone].tint}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${TONES[tone].dot}`} aria-hidden />
      {children}
    </span>
  )
}

/** A photo, or a clear "not taken" box. Opens full size in a new tab. */
export function PhotoTile({ url, label, caption, alt, empty = 'Not taken yet', aspect = 'aspect-[4/3]' }) {
  return (
    <figure className="min-w-0">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-btn bg-line/40" title="Open full size">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link */}
          <img src={url} alt={alt ?? label} className={`${aspect} w-full object-cover transition-transform duration-200 hover:scale-[1.02]`} />
        </a>
      ) : (
        <div className={`${aspect} flex w-full flex-col items-center justify-center gap-1.5 rounded-btn border border-dashed border-line bg-paper text-faint`}>
          <IconImage className="h-6 w-6" strokeWidth={1.6} />
          <span className="text-xs">{empty}</span>
        </div>
      )}
      {(label || caption) && (
        <figcaption className="mt-1.5 flex items-baseline justify-between gap-2 text-xs">
          <span className="font-medium text-ink">{label}</span>
          {caption ? <span className="truncate text-muted">{caption}</span> : null}
        </figcaption>
      )}
    </figure>
  )
}

/** Label / value pairs in two columns. */
export function Facts({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
      {items
        .filter((i) => i && i.value != null && i.value !== '')
        .map((i) => (
          <div key={i.label} className={`min-w-0 ${i.wide ? 'col-span-2' : ''}`}>
            <dt className="text-xs text-muted">{i.label}</dt>
            <dd className="mt-0.5 break-words font-medium text-ink">{i.value}</dd>
          </div>
        ))}
    </dl>
  )
}

/** A Google Maps link for a place, or nothing. */
export function PlaceLink({ lat, lng, children = 'Map' }) {
  if (lat == null || lng == null) return null
  return (
    <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-fiber hover:underline">
      <IconPin className="h-3.5 w-3.5" strokeWidth={1.8} />
      {children}
    </a>
  )
}

export function EmptyBox({ icon: Icon, title, body }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-card bg-card px-6 py-14 text-center shadow-soft">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-line/60 text-muted">
        <Icon className="h-6 w-6" strokeWidth={1.6} />
      </span>
      <p className="font-bold">{title}</p>
      {body ? <p className="max-w-sm text-sm text-muted">{body}</p> : null}
    </div>
  )
}

export function SkeletonRows({ rows = 5 }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="shimmer h-16 rounded-card bg-card shadow-soft" />
      ))}
    </div>
  )
}

/**
 * Right-hand drawer for one record (Design.md: drawer). Full screen on a phone. Escape or
 * the backdrop closes it; `footer` stays pinned for the actions.
 */
export function SideDrawer({ open, onClose, title, subtitle, pill, children, footer }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[600]" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/30 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="drawer-slide absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col bg-paper shadow-lift">
        <header className="flex items-start gap-3 border-b border-line bg-card px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-snug">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
            {pill ? <div className="mt-2">{pill}</div> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-sm btn-circle">
            <IconClose className="h-5 w-5" />
          </button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">{children}</div>
        {footer ? <footer className="border-t border-line bg-card px-5 py-4">{footer}</footer> : null}
      </aside>
    </div>
  )
}

export function Panel({ title, action, children }) {
  return (
    <section className="rounded-card bg-card p-4 shadow-soft">
      {title || action ? (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title ? <h3 className="text-sm font-bold">{title}</h3> : <span />}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  )
}
