'use client'

import { useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useBuildingMarkers } from '@/hooks/useBuildingMarkers'
import { filterMarkers } from '@/lib/building-filters'
import { useZones } from '@/hooks/useZones'
import { useFibers } from '@/hooks/useFibers'
import { usePops } from '@/hooks/usePops'
import { useAuthStore } from '@/stores/auth-store'
import { canAct, canManageFiber, isAcquisition } from '@/lib/roles'
import { AcquisitionMap } from '@/components/map/AcquisitionMap'
import { FilterSheet } from '@/components/map/FilterSheet'
import { useDetailStack } from '@/components/fiber/details/useDetailStack'
import { MapLegend } from '@/components/map/MapLegend'
import { buildingGroup, countBuildingGroups } from '@/lib/map-layers'
import { countPartlyLive } from '@/lib/building-wings'
import { Fab } from '@/components/ui/Fab'
import MapSearchBox from '@/components/map/MapSearchBox'

const BuildingsMap = dynamic(() => import('@/components/map/BuildingsMap'), { ssr: false })
// Client-only, and only ever mounted once something on the map is clicked.
const DetailDrawer = dynamic(() => import('@/components/fiber/details/DetailDrawer'), { ssr: false })

// The fiber overlay rebuilds whenever this array changes identity — one stable
// empty array for "hidden" keeps a toggled-off layer from rebuilding forever.
const NO_FIBERS = []
const NO_POPS = []
const NO_BUILDINGS = []

export default function MapPage() {
  const role = useAuthStore((s) => s.user?.role)
  // The acquisition team gets their own map: their buildings, no coverage
  // zones/fiber/operators.
  if (isAcquisition(role)) return <AcquisitionMap />
  return <CoverageMapPage />
}

function CoverageMapPage() {
  const router = useRouter()
  const role = useAuthStore((s) => s.user?.role)
  const user = useAuthStore((s) => s.user)
  const readOnlyFiber = !canManageFiber(user)
  const [filters, setFilters] = useState({})
  // The place picked in the search box: a red pin, on top of whatever layers
  // are switched on. Only on this screen — never saved.
  const [searchPin, setSearchPin] = useState(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  // Legend-driven declutter toggles.
  const [buildingsShown, setBuildingsShown] = useState(true)
  const [zonesShown, setZonesShown] = useState(true)
  const [liveShown, setLiveShown] = useState(true)
  const [notLiveShown, setNotLiveShown] = useState(true)
  const [societyShown, setSocietyShown] = useState(true)
  // Fiber layer is lazy: nothing is fetched until first toggled on. The
  // operator and zone filters scope it the way they scope buildings — filter
  // to a zone and you see that zone's cables, not every cable in the city.
  // A fiber with no zone (drawn before fibers recorded one) drops out of a
  // zone-filtered view rather than pretending to belong.
  const [fiberShown, setFiberShown] = useState(false)
  // Within the Fiber layer: closures / splitters drawn on the lines.
  const [closuresShown, setClosuresShown] = useState(true)
  const [splittersShown, setSplittersShown] = useState(true)
  const { fibers } = useFibers(fiberShown)
  const visibleFibers = useMemo(() => {
    if (!fiberShown) return NO_FIBERS
    const shown = fibers.filter(
      (fiber) =>
        (!filters.operatorId || fiber.operatorId === filters.operatorId) &&
        (!filters.zoneId || fiber.zoneId === filters.zoneId),
    )
    // `fibers` is a fresh [] on every render until the fetch lands — map any
    // empty result onto the stable array so the overlay never rebuilds.
    return shown.length > 0 ? shown : NO_FIBERS
  }, [fiberShown, fibers, filters.operatorId, filters.zoneId])

  // POPs are few and are landmarks, so their layer starts ON (unlike Fiber).
  const [popsShown, setPopsShown] = useState(true)
  const { pops } = usePops()
  const popCount = pops?.length ?? 0
  const visiblePops = popsShown && popCount > 0 ? pops : NO_POPS
  // A POP, fiber or closure clicked on the map opens in the right-hand drawer; a
  // building keeps its own bottom card. One or the other, never both.
  const details = useDetailStack()
  // Filled by the map once it is live: centre the view on one point.
  const centreRef = useRef(null)
  // Filled by the map once it is live: where the view is centred now.
  const viewRef = useRef(null)

  // Every building in scope, fetched once per session — the map is not a page
  // of results. Reading the paginated list at pageSize=500 is what capped it.
  const { markers, loading } = useBuildingMarkers()
  // Filtering happens here rather than on the server: the whole set is already
  // in memory, so a filter change is instant and costs no request.
  const buildings = useMemo(
    () => filterMarkers(markers, filters),
    [markers, filters],
  )
  const { zones } = useZones()
  const activeFilterCount = Object.values(filters).filter(Boolean).length

  // The Buildings row is the master switch; Live / Not live / Society
  // permission filter within it (a society belongs to its own row only).
  // Memoised: a new array here makes the map re-check every marker, so it must
  // change only when the buildings or these toggles do — not when a drawer or
  // the legend opens.
  const visibleBuildings = useMemo(() => {
    if (!buildingsShown) return NO_BUILDINGS
    const groupShown = { live: liveShown, notLive: notLiveShown, society: societyShown }
    return buildings.filter((b) => groupShown[buildingGroup(b)])
  }, [buildings, buildingsShown, liveShown, notLiveShown, societyShown])
  const groupCounts = useMemo(() => countBuildingGroups(buildings), [buildings])
  const partlyLiveCount = useMemo(() => countPartlyLive(buildings), [buildings])

  return (
    // z-50 lifts the page's own stacking context above the z-40 bottom nav —
    // fixed ancestors cap children's z-index, so the legend sheet/backdrop
    // could never cover the nav from inside without it.
    <div className="fixed inset-x-0 top-0 z-50 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] transition-[left] duration-300 lg:bottom-0 lg:left-[var(--sidebar-w)]">
      <BuildingsMap
        buildings={visibleBuildings}
        zones={zonesShown ? zones : []}
        fibers={visibleFibers}
        showClosures={closuresShown}
        showSplitters={splittersShown}
        pops={visiblePops}
        selectedId={details.current?.kind === 'building' ? details.current.id : null}
        onSelect={(building) => details.open('building', building.id)}
        onPopSelect={(pop) => details.open('pop', pop.id)}
        onFiberSelect={(id) => details.open('fiber', id)}
        onClosureSelect={(id) => details.open('closure', id)}
        onSplitterSelect={(id) => details.open('splitter', id)}
        centreRef={centreRef}
        viewRef={viewRef}
        searchPin={searchPin}
      />

      {/* z-[45]: an open results list must sit above the building-count pill (z-40) below it. */}
      <div className="absolute inset-x-3 top-3 z-[45] flex items-start gap-2 lg:inset-x-6 lg:top-6">
        <MapSearchBox
          buildings={markers}
          getCenter={() => viewRef.current?.()}
          pinned={searchPin != null}
          onPlace={(pin) => {
            setSearchPin(pin)
            centreRef.current?.(pin)
          }}
          onBuilding={(building) => {
            details.open('building', building.id)
            centreRef.current?.(building)
          }}
          onClear={() => setSearchPin(null)}
        />
        <button
          onClick={() => setFiltersOpen(true)}
          className="relative min-h-12 rounded-xl border border-line bg-card px-4 font-medium shadow-md transition-colors active:bg-paper"
        >
          Filters
          {activeFilterCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-fiber text-xs font-bold text-white">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Sits BELOW the map-style switcher on mobile — on one row they collide. */}
      <p className="absolute left-1/2 top-[7.25rem] z-40 -translate-x-1/2 rounded-full border border-line bg-card px-4 py-1.5 font-mono text-[11px] uppercase tracking-wide text-muted shadow sm:top-20 lg:top-24">
        {loading
          ? 'Loading…'
          : `${visibleBuildings.length} building${visibleBuildings.length === 1 ? '' : 's'}${
              zonesShown && zones.length ? ` · ${zones.length} zones` : ''
            }`}
      </p>

      <MapLegend
        buildingCount={buildings.length}
        liveCount={groupCounts.live}
        notLiveCount={groupCounts.notLive}
        partlyLiveCount={partlyLiveCount}
        societyCount={groupCounts.society}
        societyShown={societyShown}
        onToggleSociety={() => setSocietyShown((v) => !v)}
        buildingsShown={buildingsShown}
        onToggleBuildings={() => setBuildingsShown((v) => !v)}
        zonesShown={zonesShown}
        zoneCount={zones.length}
        onToggleZones={() => setZonesShown((v) => !v)}
        liveShown={liveShown}
        onToggleLive={() => setLiveShown((v) => !v)}
        notLiveShown={notLiveShown}
        onToggleNotLive={() => setNotLiveShown((v) => !v)}
        fiberShown={fiberShown}
        fiberCount={visibleFibers.length}
        onToggleFiber={() => setFiberShown((v) => !v)}
        closuresShown={closuresShown}
        onToggleClosures={() => setClosuresShown((v) => !v)}
        splittersShown={splittersShown}
        onToggleSplitters={() => setSplittersShown((v) => !v)}
        popsShown={popsShown}
        popCount={popCount}
        onTogglePops={() => setPopsShown((v) => !v)}
      />

      <DetailDrawer
        stack={details.stack}
        readOnly={readOnlyFiber}
        onOpen={details.push}
        onBack={details.back}
        onClose={details.close}
        onCentre={(point) => centreRef.current?.(point)}
        onEditFiber={(fiber) => router.push(`/admin/fiber?edit=${fiber.id}`)}
        onEditPop={(pop) => router.push(`/admin/pops?edit=${pop.id}`)}
      />

      <FilterSheet
        open={filtersOpen}
        filters={filters}
        onApply={setFilters}
        onClose={() => setFiltersOpen(false)}
      />
      {/* A view-only login (READ_ONLY) adds nothing. */}
      {!details.current && canAct(user) && <Fab href="/buildings/add" label="Add Building" />}
    </div>
  )
}
