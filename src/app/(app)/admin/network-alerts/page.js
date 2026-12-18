'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchInput } from '@/components/ui/SearchInput'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyBox, Facts, Panel, SideDrawer, StatusPill, SummaryTile } from '@/components/field/FieldParts'
import { IconLayers, IconRadioTower, IconServer, IconUnplug, IconZap } from '@/components/ui/icons'
import AlertMap from '@/components/network-alerts/AlertMap'
import { causeLabel, causeTone, customersLine, durationText, updatedText } from '@/lib/network-alerts'
import { canAct } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

/**
 * Network alerts for the admin (spec docs/superpowers/specs/2026-12-04-olt-network-alerts-design.md): the OLT
 * portal's incidents, copied every 2 min, linked to our customers, buildings, zones and POP. Fibre cuts still open
 * after 10 min also reach the admins' phones. Read-only: nothing here changes the portal.
 */
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null)
const TILES = [
  { key: 'fiber', label: 'Fibre cuts', icon: IconUnplug, tone: 'bad', query: { cause: 'fiber' } },
  { key: 'power', label: 'Power cuts', icon: IconZap, tone: 'warn', query: { cause: 'power' } },
  { key: 'olt', label: 'OLT down', icon: IconServer, tone: 'muted', query: { kind: 'olt_outage' } },
  { key: 'all', label: 'All', icon: IconLayers, tone: 'muted', query: {} },
]
const where = (r) => [r.pon, r.oltName].filter(Boolean).join(' · ')

function AlertDrawer({ id, onClose }) {
  const router = useRouter()
  // A view-only login (READ_ONLY) cannot open customer pages: it keeps the names as plain text.
  const linkCustomers = canAct(useAuthStore((s) => s.user))
  const [a, setA] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    apiClient
      .get(`/network-alerts/${id}`)
      .then((res) => setA(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load the alert')))
  }, [id])
  const pick = useCallback((bid) => router.push(`/buildings/${bid}`), [router])
  const now = new Date()

  return (
    <SideDrawer
      open
      onClose={onClose}
      title={a ? causeLabel(a.cause, a.kind) : 'Network alert'}
      subtitle={a ? where(a) : null}
      pill={a ? <StatusPill tone={a.state === 'open' ? causeTone(a.cause) : 'ok'}>{a.state === 'open' ? 'Open' : 'Cleared'}</StatusPill> : null}
    >
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {!a ? (
        !error && <p className="text-sm text-muted">Loading…</p>
      ) : (
        <>
          <Panel title={a.state === 'open' ? `Open for ${durationText(a.openedAt, null, now)}` : `Lasted ${durationText(a.openedAt, a.resolvedAt, now)}`}>
            <Facts
              items={[
                { label: 'Customers down', value: String(a.customerCount) },
                { label: 'ONUs down', value: String(a.onuCount) },
                { label: 'Found in our customers', value: `${a.matchedCustomers} (the portal lists only some)` },
                { label: 'Zone', value: a.zones.join(', ') || null },
                { label: 'POP', value: a.pop?.name ?? 'Not linked — fill in this OLT’s IP on the POP' },
                { label: 'OLT', value: a.olt?.name ?? a.oltName },
                { label: 'Distance', value: a.distMinM != null && a.distMaxM != null ? `About ${a.distMinM}–${a.distMaxM} m from the OLT` : null },
                { label: 'The portal says', value: a.message, wide: true },
              ]}
            />
          </Panel>
          {a.buildings.length || a.pop ? <AlertMap buildings={a.buildings} pop={a.pop} onPick={pick} /> : null}
          {a.buildings.length ? (
            <Panel title={`Buildings · ${a.buildings.length}`}>
              <ul className="divide-y divide-line text-sm">
                {a.buildings.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 py-2">
                    <Link href={`/buildings/${b.id}`} className="font-medium text-ink hover:underline">
                      {b.name}
                    </Link>
                    <span className="text-muted">
                      {b.count} down{b.zone ? ` · ${b.zone}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          {a.customers.length ? (
            <Panel title={`Customers found here · ${a.customers.length}`}>
              <ul className="divide-y divide-line text-sm">
                {a.customers.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      {linkCustomers ? (
                        <Link href={`/customers/${c.id}`} className="font-medium text-ink hover:underline">
                          {c.name}
                        </Link>
                      ) : (
                        <p className="font-medium text-ink">{c.name}</p>
                      )}
                      <p className="truncate text-xs text-muted">{[c.username, c.building ? [c.building.name, c.wing].filter(Boolean).join(' · ') : c.zone].filter(Boolean).join(' · ')}</p>
                    </div>
                    <span className="tabular-nums text-muted">{c.mobile}</span>
                  </li>
                ))}
              </ul>
              {a.unmatched.length ? <p className="mt-2 text-xs text-faint">Not in our customers: {a.unmatched.join(', ')}</p> : null}
            </Panel>
          ) : null}
          <Panel title="Timeline">
            <ol className="space-y-2 text-sm">
              {a.timeline.map((t) => (
                <li key={`${t.what}-${t.at}`} className="flex items-center gap-3">
                  <span className="h-2 w-2 rounded-full bg-fiber" aria-hidden />
                  <span className="w-40 text-muted">{t.what}</span>
                  <span className="font-medium">{when(t.at)}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </>
      )}
    </SideDrawer>
  )
}

export default function NetworkAlertsPage() {
  const [state, setState] = useState('open')
  const [tile, setTile] = useState('all')
  const [q, setQ] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(null)
  const [showBlips, setShowBlips] = useState(false)

  const query = useMemo(() => ({ state, ...TILES.find((t) => t.key === tile).query, ...(q.trim() ? { q: q.trim() } : {}), pageSize: 200 }), [state, tile, q])
  const load = useCallback(() => {
    apiClient
      .get('/network-alerts', { params: query })
      .then((res) => {
        setData(res.data.data)
        setError(null)
      })
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load network alerts')))
  }, [query])
  useEffect(() => {
    load()
    const t = setInterval(load, 60_000) // the server copies the portal every 2 min
    return () => clearInterval(t)
  }, [load])

  const now = new Date()
  const rows = useMemo(() => (data?.rows ?? []).slice().sort((a, b) => Number(b.cause === 'fiber') - Number(a.cause === 'fiber')), [data])
  const shown = showBlips ? rows : rows.filter((r) => !r.short)
  const blips = rows.length - rows.filter((r) => !r.short).length
  const open_ = data?.counts.open
  const tileCount = (key) => (state !== 'open' || !open_ ? null : key === 'fiber' ? open_.fiber : key === 'power' ? open_.power : key === 'olt' ? open_.oltDown : key === 'all' ? open_.all : null)

  const columns = [
    {
      key: 'what',
      header: 'Alert',
      render: (r) => (
        <div className="min-w-0">
          <p className="font-bold">{causeLabel(r.cause, r.kind)}</p>
          <p className="truncate text-xs text-muted">{where(r)}</p>
        </div>
      ),
    },
    { key: 'customers', header: 'Customers', render: (r) => <span className="text-sm">{customersLine(r)}</span> },
    {
      key: 'where',
      header: 'Where',
      render: (r) => (
        <div className="min-w-0 text-sm">
          <p>{r.zones.join(', ') || '—'}</p>
          <p className="truncate text-xs text-muted">{r.topBuildings.map((b) => `${b.name} (${b.count})`).join(' · ') || (r.pop ? `POP ${r.pop.name}` : '')}</p>
        </div>
      ),
    },
    {
      key: 'time',
      header: state === 'open' ? 'Open for' : 'Lasted',
      render: (r) => (
        <div>
          <p className="tabular-nums">{durationText(r.openedAt, r.resolvedAt, now)}</p>
          <p className="text-xs text-muted">{when(r.openedAt)}</p>
        </div>
      ),
    },
  ]
  const card = (r) => (
    <button type="button" onClick={() => setOpen(r.id)} className="block w-full rounded-card bg-card p-4 text-left shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <p className="font-bold">{causeLabel(r.cause, r.kind)}</p>
        <span className="tabular-nums text-sm text-muted">{durationText(r.openedAt, r.resolvedAt, now)}</span>
      </div>
      <p className="mt-1 truncate text-xs text-muted">{where(r)}</p>
      <p className="mt-2 text-sm">{customersLine(r)}</p>
      <p className="mt-1 text-xs text-faint">{[r.zones.join(', '), r.topBuildings.map((b) => `${b.name} (${b.count})`).join(' · ')].filter(Boolean).join(' · ')}</p>
    </button>
  )

  const sub = !data ? 'From the OLT portal' : !data.connected ? 'Not connected to the OLT portal' : `${updatedText(data.lastOkAt, now)} · fibre cuts open over 10 min also reach admins’ phones`

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Network alerts" sub={sub} />
      {data?.lastError ? <p className="mb-3 text-sm text-bad">Last copy failed: {data.lastError}</p> : null}
      <div className="mb-4 inline-flex rounded-full border border-line bg-paper p-1 text-sm" role="tablist" aria-label="Which alerts">
        {[
          ['open', open_ ? `Open · ${open_.all}` : 'Open'],
          ['resolved', 'Cleared today'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={state === key}
            onClick={() => {
              setState(key)
              setShowBlips(false)
            }}
            className={`rounded-full px-4 py-1.5 font-medium ${state === key ? 'bg-card text-ink shadow-soft' : 'text-muted hover:text-ink'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {TILES.map((t) => (
          <SummaryTile key={t.key} icon={t.icon} tone={t.tone} label={t.label} value={data ? (tileCount(t.key) ?? '—') : null} active={tile === t.key} onClick={() => setTile(t.key)} />
        ))}
      </div>
      <div className="mb-4 max-w-md">
        <SearchInput value={q} onChange={setQ} placeholder="Search OLT, building, zone or username" />
      </div>
      {error ? <p className="mb-3 text-sm text-bad">{error}</p> : null}
      <DataTable
        columns={columns}
        rows={shown}
        loading={!data}
        onRowClick={(r) => setOpen(r.id)}
        renderCard={card}
        emptyState={<EmptyBox icon={IconRadioTower} title={state === 'open' ? 'No open alerts' : 'Nothing cleared today'} body="The OLT portal is copied every 2 minutes." />}
      />
      {data && data.total > rows.length ? (
        <p className="mt-3 text-sm text-muted">
          Showing {rows.length} of {data.total}, fibre cuts first. Search or pick a tile to find the rest.
        </p>
      ) : null}
      {blips ? (
        <button type="button" onClick={() => setShowBlips((v) => !v)} className="mt-3 text-sm font-medium text-muted hover:underline">
          {showBlips ? 'Hide' : 'Show'} {blips} short blip{blips === 1 ? '' : 's'} (cleared within 10 min)
        </button>
      ) : null}
      {open ? <AlertDrawer id={open} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}
