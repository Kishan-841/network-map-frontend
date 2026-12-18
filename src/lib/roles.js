/**
 * Role helpers — one place that knows what each team may see.
 * The API enforces all of this too; these only shape the UI.
 */
export const ROLE_LABELS = {
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  SURVEYOR: 'Surveyor',
  ACQUISITION_AGENT: 'Acquisition agent',
  ACQUISITION_LEAD: 'Acquisition lead',
  SUPERVISOR: 'Supervisor',
  PARTNER_MANAGER: 'Partner manager',
  ACCOUNTS: 'Accounts',
  SALES_MANAGER: 'Sales manager',
  TEAM_LEADER: 'Team leader',
  SALES_EXECUTIVE: 'Sales executive',
  PERMISSION_EXECUTIVE: 'Permission Executive',
  AREA_HEAD: 'Area head',
  TECHNICIAN: 'Technician',
  READ_ONLY: 'Read only',
}

/**
 * Technicians and their area heads (spec 2026-11-27-technicians-01-roles). Their
 * workspace is the staff app; on the web they reach their profile (and an area
 * head the fibre editor, which the API lets them use).
 */
export const isFieldTech = (role) => role === 'AREA_HEAD' || role === 'TECHNICIAN'
/** The web Today page (30 Nov 2026): the admin's whole company, an area head's own team. */
export const canSeeFieldToday = (role) => role === 'ADMIN' || role === 'AREA_HEAD'

/**
 * A view-only login (spec 2026-12-18-read-only-role): reads the map, buildings and
 * the network pages like an admin, and changes nothing. The API refuses its writes
 * too; these only shape the UI.
 */
export const isReadOnly = (role) => role === 'READ_ONLY'
/** May this user change things? False for READ_ONLY (and for no user). Pages hide action buttons with it. */
export const canAct = (user) => Boolean(user?.role) && !isReadOnly(user.role)
/** Reads as an admin does — ADMIN and READ_ONLY. */
export const seesAsAdmin = (user) => user?.role === 'ADMIN' || isReadOnly(user?.role)
/** Everything a READ_ONLY user may open (and their sub-paths). */
export const READ_ONLY_PAGES = [
  '/map',
  '/buildings',
  '/admin/fiber',
  '/admin/pops',
  '/admin/closures',
  '/admin/splitters',
  '/admin/network-alerts',
  '/admin/fibre-cuts',
  '/admin/power-jobs',
  '/admin/pop-maintenance',
  '/profile',
]
const READ_ONLY_ADMIN_PAGES = READ_ONLY_PAGES.filter((p) => p.startsWith('/admin/'))
const underPage = (pathname, p) => pathname === p || pathname.startsWith(`${p}/`)
// Writes under an otherwise readable page: adding a building, a building's customers.
const READ_ONLY_BLOCKED = [/^\/buildings\/add(\/|$)/, /^\/buildings\/[^/]+\/customers(\/|$)/]
/** The admin-section links a READ_ONLY user gets in the sidebar / phone More (Map, Buildings, Profile are the role's own tabs). */
export const readOnlyNavFor = (user) => (isReadOnly(user?.role) ? READ_ONLY_ADMIN_PAGES : [])

export const isPermissionExecutive = (role) => role === 'PERMISSION_EXECUTIVE'

export const isAgent = (role) => role === 'ACQUISITION_AGENT'
export const isLead = (role) => role === 'ACQUISITION_LEAD'
/** Acquisition team: no map, zones, operators or fiber anywhere. */
export const isAcquisition = (role) => isAgent(role) || isLead(role)
/** The coverage team that owns the map and the existing registry. */
export const isCoverage = (role) => ['ADMIN', 'MANAGER', 'SURVEYOR'].includes(role)
/** Oversight across BOTH registries — sees every building, edits any of them. */
export const isSupervisor = (role) => role === 'SUPERVISOR'
/** Recruits external referral partners; never touches the building registry. */
export const isPartnerManager = (role) => role === 'PARTNER_MANAGER'
/**
 * Finance. Records that a partner has been paid and nothing else — no
 * registry, no map, and none of the customers' details behind the earnings.
 */
export const isAccounts = (role) => role === 'ACCOUNTS'
/** Field-sales hierarchy: works assigned buildings, records visits + inquiries. */
export const SALES_ROLES = ['SALES_MANAGER', 'TEAM_LEADER', 'SALES_EXECUTIVE']
export const isSales = (role) => SALES_ROLES.includes(role)
export const isSalesManager = (role) => role === 'SALES_MANAGER'
export const isTeamLeader = (role) => role === 'TEAM_LEADER'
export const isSalesExecutive = (role) => role === 'SALES_EXECUTIVE'
/** May assign / distribute buildings down the sales chain (mirrors the API's ASSIGNER). */
export const canAssignSalesBuildings = (role) => ['ADMIN', 'SALES_MANAGER', 'TEAM_LEADER'].includes(role)

/** May upload and edit a team's visit plan (mirrors the API's /sales/tasks PLANNER gate). */
export const canPlanVisits = (role) => ['ADMIN', 'SALES_MANAGER', 'TEAM_LEADER'].includes(role)

/** Is given visit-plan tasks (mirrors the API's assignees): sees Calendar and Overdue. */
export const receivesVisitTasks = (role) => role === 'SALES_EXECUTIVE' || role === 'TEAM_LEADER'

/** May give team leaders zones (mirrors the API's /sales/team-leaders gate). */
export const canManageTeamZones = (role) => role === 'ADMIN' || role === 'SALES_MANAGER'

/** Who the assign picker offers: never a team leader — they work zones now. */
export const assignTargets = (team) => (team ?? []).filter((u) => u.role !== 'TEAM_LEADER')
/**
 * A zone manager: works only the zones an admin gave them, and runs a team of
 * surveyors (Users → "My team"). Mirrors the API's zone-scoped MANAGER.
 */
export const isZoneManager = (role) => role === 'MANAGER'

/**
 * Dashboard charts drawn across every zone (surveys over time, by operator).
 * ADMIN only — the API sends them empty to anyone who reads by zone.
 */
export const seesCompanyWideCharts = (role) => role === 'ADMIN'

/**
 * May create and edit building CONTENT, whoever logged it (a MANAGER only
 * within their own zones — the API scopes which buildings they can reach). Distinct from
 * administration (users, zones, operators, logs), which stays with ADMIN.
 * One list so a new role is one edit here, not a hunt through the components.
 */
export const canManageBuildings = (role) => ['ADMIN', 'MANAGER', 'SUPERVISOR'].includes(role)

// May this user edit buildings at all (mirrors `requireBuildingEdit` on the
// API): ADMIN/MANAGER/SUPERVISOR always; a SURVEYOR needs the granted tick.
export const canEditBuildingsAtAll = (user) =>
  ['ADMIN', 'MANAGER', 'SUPERVISOR'].includes(user?.role) ||
  (user?.role === 'SURVEYOR' && user?.canEditBuildings === true)

// May bulk-assign an OLT + PON port. Wider than building editing (user's
// choice): EVERY coverage role, a SURVEYOR with no edit tick included. Mirrors
// `requireOltAssign` / OLT_ASSIGN_ROLES on the API; the server still scopes the
// buildings to the actor's zone, so a surveyor can only map their own zone.
export const OLT_ASSIGN_ROLES = ['ADMIN', 'MANAGER', 'SUPERVISOR', 'SURVEYOR']
export const canAssignOlt = (role) => OLT_ASSIGN_ROLES.includes(role)

/** Put a customer under a building (spec 2026-12-03) — mirrors PATCH /customers/:id/building. */
export const CUSTOMER_BUILDING_ROLES = ['ADMIN', 'SUPERVISOR', 'MANAGER', 'SURVEYOR', 'AREA_HEAD', 'TECHNICIAN']
export const canAssignCustomerBuilding = (role) => CUSTOMER_BUILDING_ROLES.includes(role)

/**
 * May edit THIS building. The roles above may edit any of them; a SURVEYOR
 * needs the per-user grant an ADMIN ticks on Users → Assign accesses, and then
 * only for what they logged themselves. Takes the whole user and the building,
 * because ownership is half the answer. Mirrors `mayEditBuildings` in the
 * API's middleware/auth.js, which also re-checks the creator server-side.
 */
export const BUILDING_EDIT_ROLES = ['SURVEYOR']
export const canEditBuilding = (user, building) =>
  // An (approved) society keeps its history: only an admin edits it here, through
  // the logged society edit — the API answers anyone else 403.
  building?.source === 'PERMISSION'
    ? user?.role === 'ADMIN'
    : canManageBuildings(user?.role) ||
      (user?.canEditBuildings === true &&
        BUILDING_EDIT_ROLES.includes(user?.role) &&
        Boolean(building?.createdById) &&
        building.createdById === user?.id)

// May locate a building's wings (spec 2026-10-14): whoever may edit it, or —
// edit tick or not — the surveyor who added it (owner's call, 15 Oct).
// Mirrors assertCanEditWings on the API. Never a society for a non-admin.
export const canLocateWings = (user, building) =>
  canEditBuilding(user, building) ||
  (building?.source !== 'PERMISSION' &&
    user?.role === 'SURVEYOR' &&
    Boolean(building?.createdById) &&
    building.createdById === user?.id)


/**
 * May build and edit the fiber network — draw routes, add closures, splitters
 * and POPs, mark a fiber cut or restored. A per-user grant, not a role
 * privilege: an ADMIN ticks the user on Users → Assign accesses. Takes the
 * whole USER, not the role. Mirrors `mayManageFiber` in the API's
 * middleware/auth.js — the role list applies to a ticked user too.
 */
export const FIBER_ACCESS_ROLES = ['MANAGER', 'SURVEYOR', 'SUPERVISOR']
export const canManageFiber = (user) =>
  user?.role === 'ADMIN' ||
  // An area head edits the network by role, no tick (mirrors backend mayManageFiber).
  user?.role === 'AREA_HEAD' ||
  (user?.canManageFiber === true && FIBER_ACCESS_ROLES.includes(user?.role))
/**
 * Editing one closure / splitter: the fibre tick (ADMIN always), or being the
 * person who created it — they may fix their own work even after the tick is
 * removed. Mirrors backend requireFiberWriteOrCreator. `record` carries
 * `createdBy: { id }` (detail reads) or `createdById`.
 */
export const canEditFiberItem = (user, record) => {
  if (canManageFiber(user)) return true
  const makerId = record?.createdBy?.id ?? record?.createdById
  return Boolean(user?.id && makerId && makerId === user.id)
}
/**
 * Editing one FIBRE (owner, 30 Nov 2026): the admin, or whoever created it — and they still
 * need fibre access. Mirrors backend fiber.service assertFiberOwner.
 */
export const canEditFiberRecord = (user, fiber) => {
  if (user?.role === 'ADMIN') return true
  const makerId = fiber?.createdBy?.id ?? fiber?.createdById
  return canManageFiber(user) && Boolean(user?.id && makerId && makerId === user.id)
}
/** Which per-user ticks a role can hold at all — drives Assign accesses. */
export const ACCESS_ROLES = {
  canManageFiber: FIBER_ACCESS_ROLES,
  canEditBuildings: BUILDING_EDIT_ROLES,
}
export const mayHoldAccess = (role, access) => (ACCESS_ROLES[access] ?? []).includes(role)

/**
 * The admin pages fiber access opens. POPs belong here too: a POP is where the
 * network starts, so whoever draws the cable records the site it runs from.
 */
const FIBER_PAGES = [
  { href: '/admin/fiber', label: 'Fibers' },
  { href: '/admin/closures', label: 'Closures' },
  { href: '/admin/pops', label: 'POPs' },
  { href: '/admin/splitters', label: 'Splitters' },
]
export const FIBER_PAGE_HREFS = FIBER_PAGES.map(({ href }) => href)
const isFiberPage = (pathname) =>
  FIBER_PAGES.some(({ href }) => pathname === href || pathname.startsWith(`${href}/`))

// A zone manager's one admin page: Users itself ("My team") — not its
// sub-pages (Assign accesses is the admin's). usePathname carries no query.
const MANAGER_ADMIN_PATHS = ['/admin/users', '/admin/users/']

/**
 * The /admin section's gate. The fiber pages follow the tick — so an unticked
 * manager is kept out of them; partner approvals follow canApprovePartners.
 * A zone manager otherwise opens only the Users page itself (their own team
 * of surveyors); the company setup — Zones, Operators, Building types, Cities, System logs,
 * App releases — is the admin's alone, as on the API.
 */
export const mayOpenAdminPath = (user, pathname) =>
  isReadOnly(user?.role)
    ? READ_ONLY_ADMIN_PAGES.some((p) => underPage(pathname, p))
    : isFiberPage(pathname)
    ? canManageFiber(user)
    : // Partner approvals follow who may approve (admin, sales manager) — the
      // same people the API lets through.
      pathname.startsWith('/admin/partner-approvals')
      ? canApprovePartners(user?.role)
      : user?.role === 'ADMIN' || (user?.role === 'MANAGER' && MANAGER_ADMIN_PATHS.includes(pathname))

/**
 * Sidebar links for a ticked user who is not an admin. The admin already has
 * these inside the full Manage group, so gets nothing extra here.
 */
export const fiberNavFor = (user) =>
  user?.role !== 'ADMIN' && canManageFiber(user) ? FIBER_PAGES : []

/**
 * May work the partner network — recruit partners, see their leads, quote the
 * rate card. A partner manager does ONLY this and sees only their own
 * partners; an admin and a sales manager see the whole network. Mirrors the
 * API (`backend/src/lib/partner-access.js`).
 */
export const canManagePartners = (role) => ['ADMIN', 'PARTNER_MANAGER', 'SALES_MANAGER'].includes(role)

/**
 * May approve or reject partners, and see / edit their documents and bank
 * details (full account number) — an admin, and a sales manager (owner's
 * choice, 6 Oct). Mirrors the API's PARTNER_APPROVERS.
 */
export const canApprovePartners = (role) => ['ADMIN', 'SALES_MANAGER'].includes(role)

/** The four partner-network pages a sales manager works, beside their sales tabs. */
export const SALES_MANAGER_PARTNER_HREFS = ['/partner-dashboard', '/partners', '/leads', '/admin/partner-approvals']

/** Partner-network links this role gets on top of its own nav (sidebar group / phone More). */
export const partnerNavFor = (role) => (role === 'SALES_MANAGER' ? SALES_MANAGER_PARTNER_HREFS : [])

export const DESIGNATIONS = [
  { value: 'CHAIRMAN', label: 'Chairman' },
  { value: 'SECRETARY', label: 'Secretary' },
  { value: 'MANAGER', label: 'Manager' },
  { value: 'OWNER', label: 'Owner' },
  { value: 'TREASURER', label: 'Treasurer' },
  { value: 'COMMITTEE_MEMBER', label: 'Committee member' },
  { value: 'WATCHMAN', label: 'Watchman' },
  { value: 'OTHER', label: 'Other' },
]
export const designationLabel = (value) =>
  DESIGNATIONS.find((d) => d.value === value)?.label ?? value

/** Where a role lands after login — each team starts on its own home. */
export const homePathFor = (role) =>
  isAgent(role)
    ? '/buildings'
    : isLead(role)
      ? '/acquisition'
      : // A supervisor oversees everything — the map is the overview, and the
        // coverage dashboard is not theirs.
        isSupervisor(role)
        ? '/map'
        : isReadOnly(role)
          ? '/map'
          : isPartnerManager(role)
          ? '/partner-dashboard'
          : isAccounts(role)
            ? '/payouts'
            : isSales(role)
              ? '/sales'
              : isPermissionExecutive(role)
                ? '/societies'
                : role === 'AREA_HEAD'
                  ? '/today'
                  : isFieldTech(role)
                    ? '/profile'
                  : '/dashboard'

/** Route prefixes each role must never reach. */
const COVERAGE_ONLY = ['/dashboard', '/admin']
// A supervisor reads every building but administers nothing, and has no
// coverage dashboard of its own.
const OFF_LIMITS_FOR_SUPERVISOR = ['/dashboard', '/admin', '/acquisition']
// A partner manager works with people, not the registry: everything about
// buildings, zones and the map is off limits.
const PARTNER_MANAGER_ALLOWED = [
  '/partner-dashboard',
  '/partners',
  '/referrals',
  '/leads',
  '/calculator',
  '/profile',
]
/**
 * The partner network. Only the admin and the partner managers, mirroring the
 * API, which refuses everyone else with a 403.
 *
 * A lead carries a member of the public's name and mobile number, so reaching
 * it needs a reason rather than a senior-sounding role — a manager or
 * supervisor oversees the building registry, not other people's customers.
 */
// The calculator is included because it IS the commission structure — what
// every partner is paid — not just a convenience tool.
const PARTNER_NETWORK = ['/partner-dashboard', '/partners', '/referrals', '/leads', '/calculator']
/** Accounts reaches payouts and their own profile. Nothing else. */
const ACCOUNTS_ALLOWED = ['/payouts', '/profile']
/** The field-sales team reach only their own workspace and profile. */
const SALES_ALLOWED = ['/sales', '/profile']
/** A permission executive reaches only their society capture + profile. */
const PERMISSION_ALLOWED = ['/societies', '/profile']
/** Technicians: their profile on the web (they work in the app). Area heads also get Today. */
const FIELD_TECH_ALLOWED = ['/profile']
const AREA_HEAD_ALLOWED = ['/today', '/tracking', '/profile']
export const isForbiddenPath = (role, pathname, user) => {
  // Today and Team on map: admin + area heads only, whatever other rule a role falls under.
  if (pathname === '/today' || pathname.startsWith('/today/')) return !canSeeFieldToday(role)
  if (pathname === '/tracking' || pathname.startsWith('/tracking/')) return !canSeeFieldToday(role)
  // Society permissions are the permission executive's (their own) and the
  // admin's (everyone's, read + visit updates — the admin does not add one:
  // an admin's POST /buildings makes a coverage building). Nobody else.
  if (pathname.startsWith('/societies')) {
    if (isPermissionExecutive(role)) return false
    // Phase 3: the zone's surveyor reads approved societies in their zones
    // (the API scopes the list) to fill the site survey — and never adds one.
    if (role === 'ADMIN' || role === 'SURVEYOR') return pathname.startsWith('/societies/add')
    return true
  }
  // Allow-list: a view-only login reaches the listed pages, minus their write sub-pages.
  if (isReadOnly(role))
    return (
      !READ_ONLY_PAGES.some((p) => underPage(pathname, p)) || READ_ONLY_BLOCKED.some((re) => re.test(pathname))
    )
  // Checked before the per-role rules below, so a new role cannot reach the
  // partner network just by not appearing in any of them.
  if (PARTNER_NETWORK.some((p) => pathname.startsWith(p)) && !canManagePartners(role)) return true
  // Allow-list, like the partner manager: a new staff route must not become
  // reachable by finance just because nobody remembered to exclude it.
  if (isAccounts(role)) return !ACCOUNTS_ALLOWED.some((p) => pathname.startsWith(p))
  // Fiber access opens exactly two pages under /admin, for whoever holds it
  // (only ever a map role — canManageFiber checks). Below the accounts rule
  // on purpose: finance stays on its allow-list whatever a flag says.
  if (isFiberPage(pathname) && canManageFiber(user)) return false
  // Allow-list: the sales team reach only /sales and /profile, whatever new
  // staff route is added elsewhere.
  // A sales manager also runs four partner-network pages (and only those —
  // not referrals, payouts or the calculator).
  if (isSales(role)) {
    const allowed = role === 'SALES_MANAGER' ? [...SALES_ALLOWED, ...SALES_MANAGER_PARTNER_HREFS] : SALES_ALLOWED
    return !allowed.some((p) => pathname.startsWith(p))
  }
  // Allow-list: technicians and area heads reach only their profile.
  if (role === 'AREA_HEAD') return !AREA_HEAD_ALLOWED.some((p) => pathname.startsWith(p))
  if (isFieldTech(role)) return !FIELD_TECH_ALLOWED.some((p) => pathname.startsWith(p))
  // Allow-list: a permission executive reaches only /societies and /profile.
  if (isPermissionExecutive(role)) return !PERMISSION_ALLOWED.some((p) => pathname.startsWith(p))
  if (isAcquisition(role)) return COVERAGE_ONLY.some((p) => pathname.startsWith(p))
  if (isSupervisor(role)) return OFF_LIMITS_FOR_SUPERVISOR.some((p) => pathname.startsWith(p))
  // Allow-list rather than deny-list: a new staff route must not silently
  // become reachable by this role just because nobody remembered to add it.
  if (isPartnerManager(role)) return !PARTNER_MANAGER_ALLOWED.some((p) => pathname.startsWith(p))
  return false
}
