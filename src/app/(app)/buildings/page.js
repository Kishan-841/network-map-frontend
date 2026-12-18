'use client'

import Link from 'next/link'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useBuildings } from '@/hooks/useBuildings'
import { TIER_LABEL, TIER_STYLE } from '@/lib/home-pass-tier'
import { useOperators } from '@/hooks/useOperators'
import { useCities } from '@/hooks/useCities'
import { useAuthStore } from '@/stores/auth-store'
import { usePops } from '@/hooks/usePops'
import { AssignOltModal } from '@/components/buildings/AssignOltModal'
import { AssignToTeamModal } from '@/components/sales/AssignToTeamModal'
import { invalidateSalesBuildings } from '@/hooks/useSales'
import { canAssignOlt as canAssignOltRole } from '@/lib/roles'
import { BuildingCard, BuildingCardSkeleton } from '@/components/buildings/BuildingCard'
import { PageHeader } from '@/components/ui/PageHeader'
import { Select } from '@/components/ui/Input'
import { DataTable } from '@/components/ui/DataTable'
import { Toast } from '@/components/ui/Toast'
import { Fab } from '@/components/ui/Fab'
import {
  IconPlus,
  IconSearch,
  IconBuildings,
  IconUpload,
  IconDownload,
  IconFilters,
} from '@/components/ui/icons'
import { exportBuildings } from '@/lib/export-buildings'
import { isSociety } from '@/lib/society'
import { SocietyBadge } from '@/components/societies/SocietyBadge'
import { BulkLiveBar } from '@/components/buildings/BulkLiveBar'
import { ImportBuildingsModal } from '@/components/buildings/ImportBuildingsModal'
import { ImportCustomersModal } from '@/components/customers/ImportCustomersModal'
import BuildingFilterSheet from '@/components/buildings/BuildingFilterSheet'
import { useZones, invalidateZones } from '@/hooks/useZones'
import { invalidateOperators } from '@/hooks/useOperators'
import {
  isAgent,
  isLead,
  isAcquisition,
  isSupervisor,
  designationLabel,
  canManageBuildings,
  canAct,
  seesAsAdmin,
} from '@/lib/roles'
import { useUsers } from '@/hooks/useUsers'
import { zoneManagerGate, isZonelessManager } from '@/lib/manager-team'
import { NoZonesNotice } from '@/components/buildings/NoZonesNotice'

const SEARCH_DEBOUNCE_MS = 350

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })

/**
 * Home-pass tier, computed by the API so the boundaries live in exactly one
 * place. Colour is a single-hue ladder that darkens as the tier rises — the
 * name is always present, so the tier never depends on colour alone.
 */
function TierBadge({ building }) {
  const tier = building.homePassTier
  // No figure recorded is a different fact from "small" — say so, don't
  // quietly render the bottom tier.
  if (!tier) return <span className="text-sm text-faint">—</span>
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${TIER_STYLE[tier]}`}
      title={`${building.details?.homePass ?? 0} home pass`}
    >
      {TIER_LABEL[tier]}
    </span>
  )
}
const TIER_COLUMN = {
  key: 'tier',
  header: 'Tier',
  render: (b) => <TierBadge building={b} />,
}

const COLUMNS = [
  {
    key: 'buildingName',
    header: 'Building',
    // Cap the width so long addresses truncate instead of widening the table
    // (which pushed the Added column into a horizontal scroll).
    className: 'max-w-[460px]',
    render: (b) => (
      <div className="min-w-0 max-w-[460px]">
        <p className="flex min-w-0 items-center gap-2">
          <span className="truncate font-bold">{b.buildingName}</span>
          {isSociety(b) && <SocietyBadge />}
        </p>
        <p className="truncate text-xs font-normal text-muted">{b.formattedAddress}</p>
      </div>
    ),
  },
  {
    key: 'zone',
    header: 'Zone',
    render: (b) => <span className="line-clamp-2">{b.zone?.name ?? '—'}</span>,
    className: 'max-w-[160px] text-muted',
  },
  {
    key: 'homePass',
    header: 'Home pass',
    render: (b) => b.details?.homePass ?? '—',
    className: 'tabular-nums text-muted',
  },
  TIER_COLUMN,
  {
    key: 'createdAt',
    header: 'Added',
    render: (b) => dateFormat.format(new Date(b.createdAt)),
    className: 'tabular-nums text-muted',
  },
]

// Acquisition rows carry a contact person + pincode instead of a zone.
const ACQUISITION_COLUMNS = [
  {
    key: 'buildingName',
    header: 'Building',
    className: 'max-w-[380px]',
    render: (b) => (
      <div className="min-w-0 max-w-[380px]">
        <p className="truncate font-bold">{b.buildingName}</p>
        <p className="truncate text-xs font-normal text-muted">{b.formattedAddress}</p>
      </div>
    ),
  },
  {
    key: 'contact',
    header: 'Contact person',
    render: (b) =>
      b.contact ? (
        <div className="min-w-0">
          <p className="truncate">{b.contact.contactName}</p>
          <p className="truncate text-xs text-muted">
            {b.contact.designation === 'OTHER'
              ? b.contact.designationOther
              : designationLabel(b.contact.designation)}
            {b.contact.contactPhone ? ` · ${b.contact.contactPhone}` : ''}
          </p>
        </div>
      ) : (
        '—'
      ),
    className: 'max-w-[220px]',
  },
  {
    key: 'pincode',
    header: 'Pincode',
    render: (b) => b.pincode ?? '—',
    className: 'tabular-nums text-muted',
  },
  {
    key: 'createdAt',
    header: 'Added',
    render: (b) => dateFormat.format(new Date(b.createdAt)),
    className: 'tabular-nums text-muted',
  },
]

/**
 * A supervisor's list mixes both registries, so each row has to say which one
 * it came from — a coverage row and an acquisition row otherwise look alike
 * while meaning very different things (zone vs pincode, surveyor vs agent).
 */
const REGISTRY_COLUMN = {
  key: 'source',
  header: 'Registry',
  render: (b) => (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${
        b.source === 'ACQUISITION' || isSociety(b) ? 'bg-doc-tint text-doc' : 'bg-fiber-tint text-fiber'
      }`}
    >
      {b.source === 'ACQUISITION' ? 'Acquisition' : isSociety(b) ? 'Society' : 'Coverage'}
    </span>
  ),
}
const ADDED_BY_COLUMN = {
  key: 'addedBy',
  header: 'Added by',
  render: (b) => b.createdBy?.name ?? '—',
  className: 'max-w-[150px] text-muted',
}
// Everything, whoever logged it — zone for coverage rows, pincode for
// acquisition ones, both shown rather than one column that means two things.
const SUPERVISOR_COLUMNS = [
  COLUMNS[0],
  REGISTRY_COLUMN,
  {
    key: 'area',
    header: 'Zone / pincode',
    render: (b) => b.zone?.name ?? b.pincode ?? '—',
    className: 'max-w-[160px] text-muted',
  },
  ADDED_BY_COLUMN,
  TIER_COLUMN,
  COLUMNS.at(-1),
]

// Leads also see WHO logged each building.
const AGENT_COLUMN = {
  key: 'agent',
  header: 'Agent',
  render: (b) => b.createdBy?.name ?? '—',
  className: 'max-w-[160px] text-muted',
}
const LEAD_COLUMNS = [
  ...ACQUISITION_COLUMNS.slice(0, 2),
  AGENT_COLUMN,
  ...ACQUISITION_COLUMNS.slice(2),
]

function BuildingsList() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const operatorId = searchParams.get('operatorId') ?? ''
  const cityId = searchParams.get('cityId') ?? ''
  const user = useAuthStore((s) => s.user)
  const role = user?.role
  const acquisition = isAcquisition(role)
  // A view-only login (READ_ONLY) reads the registry as an admin does and changes nothing:
  // no add, import, export or bulk actions.
  const mayAct = canAct(user)
  const agentFilter = searchParams.get('createdById') ?? ''
  // Only admins/managers can list operators/cities (both APIs are role-gated);
  // a view-only login reads them as the admin does.
  const canFilterOperator = canManageBuildings(role) || seesAsAdmin(user)
  const { operators } = useOperators()
  const { cities } = useCities()
  // Leads filter their team's registry by agent and city.
  const { users } = useUsers(isLead(role))
  const agents = users.filter((u) => u.role === 'ACQUISITION_AGENT')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  // Live / not-live filter (coverage only). Local state — a status filter need
  // not live in the URL like the shareable operator/zone ones. '' = all.
  const [live, setLive] = useState('')
  // Bulk go-live is a coverage-registry action, admins and managers only.
  const canBulkEdit = canManageBuildings(role)
  const canAssignOlt = canAssignOltRole(role)
  // Admins bootstrap the sales pipeline: hand registry buildings to a manager.
  const canAssignToSales = role === 'ADMIN'
  const [assigningToSales, setAssigningToSales] = useState(false)
  // Show the selection checkboxes and bulk bar for anyone with a bulk action:
  // bulk go-live (admins/managers/supervisors) OR the OLT map (a ticked
  // surveyor). Without this a ticked surveyor could never select buildings.
  const canSelect = canBulkEdit || canAssignOlt
  const [assigningOlt, setAssigningOlt] = useState(false)
  const { pops } = usePops(canAssignOlt)
  const zoneId = searchParams.get('zoneId') ?? ''
  const tier = searchParams.get('tier') ?? ''
  const { zones, loading: zonesLoading, failed: zonesFailed } = useZones()
  // A zone manager the admin has not given zones yet sees nothing and can add
  // nothing (the API wants one of their zones) — say so instead of offering
  // "Add building". Never while the list is loading or failed to load.
  const zoneless = isZonelessManager(
    zoneManagerGate({ role, zones, loading: zonesLoading, failed: zonesFailed }),
  )
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  // "Select all N matching" — the ids are never loaded, the server resolves
  // the filter, so this works past the page (and past the 500-row list cap).
  const [selectAllMatching, setSelectAllMatching] = useState(false)
  const [toast, setToast] = useState(null)
  // Below `lg` the filter strip lives in a bottom sheet instead of a
  // sideways-scrolling row — see BuildingFilterSheet.
  const [filtersOpen, setFiltersOpen] = useState(false)

  // Server-side search: debounce keystrokes, reset to page 1 on a new query.
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [search])

  const [importOpen, setImportOpen] = useState(false)
  const [customerImportOpen, setCustomerImportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  // One source of truth for the active filter: the list requests it and the
  // bulk update replays the very same object server-side.
  const activeFilter = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      zoneId: zoneId || undefined,
      operatorId: operatorId || undefined,
      cityId: cityId || undefined,
      createdById: agentFilter || undefined,
      tier: tier || undefined,
      isLive: live === 'true' ? true : live === 'false' ? false : undefined,
    }),
    [debouncedSearch, zoneId, operatorId, cityId, agentFilter, tier, live],
  )
  const { buildings, pagination, loading, refetch } = useBuildings({
    ...activeFilter,
    page,
    pageSize,
  })

  // Any change of filter, page or page size invalidates a selection the user
  // can no longer see — silently keeping it would mark the wrong buildings.
  const filterKey = JSON.stringify({ activeFilter, page, pageSize })
  const lastFilterKey = useRef(filterKey)
  useEffect(() => {
    if (lastFilterKey.current === filterKey) return
    lastFilterKey.current = filterKey
    setSelectedIds(new Set())
    setSelectAllMatching(false)
  }, [filterKey])

  const applyFilters = (nextCityId, nextOperatorId, nextZoneId = zoneId, nextTier = tier) => {
    setPage(1)
    const params = new URLSearchParams()
    if (nextCityId) params.set('cityId', nextCityId)
    if (nextOperatorId) params.set('operatorId', nextOperatorId)
    if (nextZoneId) params.set('zoneId', nextZoneId)
    if (nextTier) params.set('tier', nextTier)
    const qs = params.toString()
    router.replace(qs ? `/buildings?${qs}` : '/buildings')
  }
  const setTier = (next) => applyFilters(cityId, operatorId, zoneId, next)
  // Changing city resets the operator unless it belongs to the new city.
  const setCity = (id) => {
    const operatorStillValid =
      operatorId && operators.some((o) => o.id === operatorId && (!id || o.city?.id === id))
    applyFilters(id, operatorStillValid ? operatorId : '', operatorStillValid ? zoneId : '')
  }
  const setOperator = (id) => {
    const zoneStillValid = zoneId && zones.some((z) => z.id === zoneId && (!id || z.operatorId === id))
    applyFilters(cityId, id, zoneStillValid ? zoneId : '')
  }
  const setZone = (id) => applyFilters(cityId, operatorId, id)
  // Zones follow the operator filter; with none set, show them all.
  const visibleZones = operatorId ? zones.filter((z) => z.operatorId === operatorId) : zones
  // Acquisition filters keep both params in the URL so the view is shareable.
  const applyAcquisitionFilters = (nextAgentId, nextCityId) => {
    setPage(1)
    const params = new URLSearchParams()
    if (nextAgentId) params.set('createdById', nextAgentId)
    if (nextCityId) params.set('cityId', nextCityId)
    const qs = params.toString()
    router.replace(qs ? `/buildings?${qs}` : '/buildings')
  }
  const visibleOperators = cityId ? operators.filter((o) => o.city?.id === cityId) : operators
  // Clearing resets every filter to its default — same setters the controls
  // themselves call, just with every value emptied at once.
  const clearFilters = () => {
    setLive('')
    if (isLead(role)) applyAcquisitionFilters('', '')
    else applyFilters('', '', '', '')
  }
  // Mirrors how the map page counts its active filters: every defined,
  // non-empty value except the free-text search.
  const activeFilterCount = Object.entries(activeFilter).filter(
    ([key, value]) => key !== 'search' && value !== undefined && value !== '',
  ).length

  // The select/date controls themselves, defined exactly once. `variant`
  // only changes each control's id (so the inline copy and the sheet copy
  // never collide) — the markup, options and change handlers are shared, so
  // the inline row and the bottom sheet can never drift apart.
  const buildFilterControls = (variant) => {
    const idSuffix = variant === 'sheet' ? '-sheet' : ''
    return [
      isLead(role) && {
        key: 'agent',
        label: 'Agent',
        className: 'w-40 shrink-0 sm:w-52 lg:ml-auto',
        control: (
          <Select
            id={`buildings-agent${idSuffix}`}
            value={agentFilter}
            onChange={(e) => applyAcquisitionFilters(e.target.value, cityId)}
          >
            <option value="">All agents</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        ),
      },
      isLead(role) && {
        key: 'acqCity',
        label: 'City',
        className: 'w-36 shrink-0 sm:w-44',
        control: (
          <Select
            id={`buildings-acq-city${idSuffix}`}
            value={cityId}
            onChange={(e) => applyAcquisitionFilters(agentFilter, e.target.value)}
          >
            <option value="">All cities</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        ),
      },
      !acquisition && {
        key: 'live',
        label: 'Status',
        className: 'w-32 shrink-0 sm:w-36',
        control: (
          <Select
            id={`buildings-live${idSuffix}`}
            value={live}
            onChange={(e) => {
              setLive(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All status</option>
            <option value="true">Live</option>
            <option value="false">Not live</option>
          </Select>
        ),
      },
      !acquisition &&
        canFilterOperator &&
        cities.length > 0 && {
          key: 'city',
          label: 'City',
          className: 'w-36 shrink-0 sm:w-44 lg:ml-auto',
          control: (
            <Select id={`buildings-city${idSuffix}`} value={cityId} onChange={(e) => setCity(e.target.value)}>
              <option value="">All cities</option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </Select>
          ),
        },
      !acquisition &&
        canFilterOperator &&
        operators.length > 0 && {
          key: 'operator',
          label: 'Operator',
          className: `w-44 shrink-0 sm:w-56 ${cities.length > 0 ? '' : 'lg:ml-auto'}`,
          control: (
            <Select
              id={`buildings-operator${idSuffix}`}
              value={operatorId}
              onChange={(e) => setOperator(e.target.value)}
            >
              <option value="">All operators</option>
              {visibleOperators.map((operator) => (
                <option key={operator.id} value={operator.id}>
                  {operator.name}
                </option>
              ))}
            </Select>
          ),
        },
      !acquisition &&
        zones.length > 0 && {
          key: 'zone',
          label: 'Zone',
          className: 'w-40 shrink-0 sm:w-48',
          control: (
            <Select id={`buildings-zone${idSuffix}`} value={zoneId} onChange={(e) => setZone(e.target.value)}>
              <option value="">All zones</option>
              {visibleZones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name}
                </option>
              ))}
            </Select>
          ),
        },
      !acquisition && {
        key: 'tier',
        label: 'Tier',
        className: 'w-36 shrink-0 sm:w-44',
        control: (
          <Select id={`buildings-tier${idSuffix}`} value={tier} onChange={(e) => setTier(e.target.value)}>
            <option value="">All tiers</option>
            {Object.entries(TIER_LABEL).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
            <option value="UNRATED">No home pass</option>
          </Select>
        ),
      },
    ].filter(Boolean)
  }

  // Names the user recognises, so a bulk confirmation says what it will touch
  // rather than making them trust an opaque count.
  const scopeLabel = [
    zoneId ? zones.find((z) => z.id === zoneId)?.name : null,
    operatorId ? operators.find((o) => o.id === operatorId)?.name : null,
    cityId ? cities.find((c) => c.id === cityId)?.name : null,
    tier ? (TIER_LABEL[tier] ?? 'No home pass') : null,
    debouncedSearch ? `“${debouncedSearch}”` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const emptyState = (
    <div className="flex flex-col items-center rounded-card bg-card px-6 py-16 text-center shadow-soft">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-fiber-tint text-fiber">
        <IconBuildings className="h-7 w-7" strokeWidth={1.8} />
      </span>
      <p className="mt-4 font-bold">
        {debouncedSearch
          ? 'No buildings match your search'
          : isLead(role)
            ? 'Your team hasn’t logged anything yet'
            : acquisition
              ? 'You haven’t logged any buildings yet'
              : 'No buildings surveyed'}
      </p>
      <p className="mt-1 max-w-xs text-sm font-normal text-muted">
        {debouncedSearch
          ? 'Try a different name, address or zone.'
          : isLead(role)
            ? agentFilter || cityId
              ? 'Nothing matches these filters — try clearing them.'
              : 'Buildings your agents log will appear here.'
            : zoneless
              ? 'Buildings in your zones will appear here once an admin gives you zones.'
              : !mayAct
                ? 'No buildings yet.'
                : 'Capture your first building from its entrance to start the registry.'}
      </p>
      {!debouncedSearch && !zoneless && mayAct && (
        <Link
          href="/buildings/add"
          className="mt-5 inline-flex h-12 items-center gap-2 rounded-btn bg-fiber px-5 text-sm font-medium text-white transition-colors duration-200 hover:bg-fiber-deep"
        >
          <IconPlus className="h-4.5 w-4.5" />
          Add building
        </Link>
      )}
    </div>
  )

  return (
    <main>
      <PageHeader
        title={isAgent(role) ? 'My buildings' : isSupervisor(role) ? 'All buildings' : 'Buildings'}
        sub={
          pagination
            ? `${pagination.total} ${acquisition ? 'logged' : 'surveyed'}`
            : 'Loading…'
        }
        action={
          <div className="hidden items-center gap-2 lg:flex">
            {role === 'ADMIN' && !acquisition && (
              <button
                onClick={async () => {
                  setExporting(true)
                  try {
                    // The filter the list is showing, so the file matches the
                    // screen. Page and size are left out — they are the screen.
                    const { rows, truncated } = await exportBuildings(activeFilter)
                    setToast(
                      truncated
                        ? `Exported the first ${rows.toLocaleString('en-IN')} buildings — narrow the filter for the rest`
                        : `Exported ${rows.toLocaleString('en-IN')} building${rows === 1 ? '' : 's'}`,
                    )
                  } catch (error) {
                    setToast(error.message)
                  } finally {
                    setExporting(false)
                  }
                }}
                disabled={exporting}
                className="inline-flex h-12 items-center gap-2 rounded-btn border border-line bg-card px-4 text-sm font-medium transition-colors hover:border-fiber/50 disabled:opacity-50"
              >
                <IconDownload className="h-4.5 w-4.5" />
                {exporting ? 'Exporting…' : 'Export Excel'}
              </button>
            )}
            {role === 'ADMIN' && !acquisition && (
              <button
                onClick={() => setImportOpen(true)}
                className="inline-flex h-12 items-center gap-2 rounded-btn border border-line bg-card px-4 text-sm font-medium transition-colors hover:border-fiber/50"
              >
                <IconUpload className="h-4.5 w-4.5" />
                Bulk upload
              </button>
            )}
            {role === 'ADMIN' && (
              <button
                onClick={() => setCustomerImportOpen(true)}
                className="inline-flex h-12 items-center gap-2 rounded-btn border border-line bg-card px-4 text-sm font-medium transition-colors hover:border-fiber/50"
              >
                <IconUpload className="h-4.5 w-4.5" />
                Import customers
              </button>
            )}
            {!isLead(role) && !zoneless && mayAct && (
              <Link
                href="/buildings/add"
                className="inline-flex h-12 items-center gap-2 rounded-btn bg-fiber px-5 text-sm font-medium text-white transition-colors duration-200 hover:bg-fiber-deep"
              >
                <IconPlus className="h-4.5 w-4.5" />
                Add building
              </Link>
            )}
          </div>
        }
      />

      {zoneless && <NoZonesNotice className="mb-4" />}

      {/* Sticky search + filters — below `lg` the filters collapse into a
          single button that opens BuildingFilterSheet, so the row never has
          to scroll sideways to reach the far ones. */}
      <div className="sticky top-0 z-30 -mx-4 mb-5 flex items-center gap-3 bg-paper/80 px-4 py-2 backdrop-blur-md lg:static lg:mx-0 lg:mb-5 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div className="relative min-w-0 flex-1 lg:max-w-md">
          <IconSearch className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-faint" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search building..."
            className="h-12 w-full rounded-full border border-line bg-card pl-11 pr-4 text-[15px] shadow-soft outline-none transition-shadow duration-200 placeholder:text-faint focus:border-fiber focus:ring-2 focus:ring-fiber/15"
          />
        </div>

        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          className="relative shrink-0 min-h-12 rounded-xl border border-line bg-card px-4 font-medium shadow-md lg:hidden"
        >
          <span className="inline-flex items-center gap-1.5">
            <IconFilters className="h-4.5 w-4.5" />
            Filters
          </span>
          {activeFilterCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-fiber text-xs font-bold text-white">
              {activeFilterCount}
            </span>
          )}
        </button>

        {buildFilterControls('inline').map(({ key, className, control }) => (
          <div key={key} className={`hidden lg:block ${className}`}>
            {control}
          </div>
        ))}
      </div>

      <BuildingFilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        onClear={clearFilters}
        activeCount={activeFilterCount}
      >
        {buildFilterControls('sheet').map(({ key, label, control }) => (
          <div key={key}>
            <label className="mb-1.5 block text-sm font-medium text-muted">{label}</label>
            {control}
          </div>
        ))}
      </BuildingFilterSheet>

      <Toast key={toast} message={toast} onDone={() => setToast(null)} />

      {canSelect && (
        <BulkLiveBar
          selectedCount={selectedIds.size}
          totalMatching={pagination?.total ?? 0}
          allMatching={selectAllMatching}
          filter={activeFilter}
          ids={selectedIds}
          scopeLabel={scopeLabel}
          canMarkLive={canBulkEdit}
          canDelete={role === 'ADMIN'}
          canAssignOlt={canAssignOlt}
          onAssignOlt={() => setAssigningOlt(true)}
          canAssignToSales={canAssignToSales}
          onAssignToSales={() => setAssigningToSales(true)}
          onSelectAllMatching={() => setSelectAllMatching(true)}
          onClear={() => {
            setSelectedIds(new Set())
            setSelectAllMatching(false)
          }}
          onDone={({ count, isLive }) => {
            setSelectedIds(new Set())
            setSelectAllMatching(false)
            setToast(`${count} building${count === 1 ? '' : 's'} marked ${isLive ? 'live' : 'not live'}`)
            refetch()
          }}
          onDeleted={({ deletedCount, skipped }) => {
            setSelectedIds(new Set())
            setSelectAllMatching(false)
            setToast(
              `${deletedCount} building${deletedCount === 1 ? '' : 's'} deleted` +
                (skipped.length ? ` · ${skipped.length} kept (attached to fibers)` : ''),
            )
            refetch()
          }}
        />
      )}

      {assigningOlt && (
        <AssignOltModal
          selectedIds={selectedIds}
          rows={buildings}
          pops={pops}
          isAdmin={role === 'ADMIN'}
          onClose={() => setAssigningOlt(false)}
          onDone={({ count }) => {
            setAssigningOlt(false)
            setSelectedIds(new Set())
            setSelectAllMatching(false)
            setToast(`${count} building${count === 1 ? '' : 's'} mapped to the OLT`)
            refetch()
          }}
        />
      )}

      {assigningToSales && (
        <AssignToTeamModal
          buildingIds={[...selectedIds]}
          onClose={() => setAssigningToSales(false)}
          onDone={({ count }) => {
            setAssigningToSales(false)
            setSelectedIds(new Set())
            setSelectAllMatching(false)
            invalidateSalesBuildings()
            setToast(`${count} building${count === 1 ? '' : 's'} assigned to sales`)
            refetch()
          }}
        />
      )}

      <DataTable
        columns={
          isLead(role)
            ? LEAD_COLUMNS
            : acquisition
              ? ACQUISITION_COLUMNS
              : isSupervisor(role)
                ? SUPERVISOR_COLUMNS
                : COLUMNS
        }
        rows={loading ? null : buildings}
        loading={loading}
        renderCard={(building) => <BuildingCard building={building} />}
        renderCardSkeleton={() => <BuildingCardSkeleton />}
        onRowClick={(building) => router.push(`/buildings/${building.id}`)}
        emptyState={emptyState}
        pageSize={pageSize}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(1)
        }}
        pagination={pagination}
        onPageChange={setPage}
        selection={
          canSelect
            ? {
                selectedIds,
                onToggle: (id) => {
                  setSelectAllMatching(false)
                  setSelectedIds((prev) => {
                    const next = new Set(prev)
                    if (next.has(id)) next.delete(id)
                    else next.add(id)
                    return next
                  })
                },
                onToggleAll: (ids, checked) => {
                  setSelectAllMatching(false)
                  setSelectedIds((prev) => {
                    const next = new Set(prev)
                    ids.forEach((id) => (checked ? next.add(id) : next.delete(id)))
                    return next
                  })
                },
              }
            : undefined
        }
      />

      {importOpen && (
        <ImportBuildingsModal
          onClose={() => setImportOpen(false)}
          onImported={() => {
            // The import may have created new zones/operators.
            invalidateZones()
            invalidateOperators()
            refetch()
          }}
        />
      )}

      {customerImportOpen && (
        <ImportCustomersModal
          onClose={() => setCustomerImportOpen(false)}
          // The modal shows its own result stage; the building list is unchanged.
          onImported={() => {
            // Customers live on their own endpoint — nothing on this list to refresh.
          }}
        />
      )}

      {!isLead(role) && !zoneless && mayAct && <Fab href="/buildings/add" label="Add building" />}
    </main>
  )
}

// useSearchParams must sit inside a Suspense boundary in the App Router.
export default function BuildingsPage() {
  return (
    <Suspense fallback={null}>
      <BuildingsList />
    </Suspense>
  )
}
