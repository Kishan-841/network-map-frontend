import { describe, it, expect, vi } from 'vitest'

// The real icons module is JSX in a .js file, which vitest's node transform
// cannot parse; the links only need *something* in the icon slot.
vi.mock('@/components/ui/icons', () =>
  Object.fromEntries(
    [
      'IconMap',
      'IconLayers',
      'IconPin',
      'IconNavigate',
      'IconZap',
      'IconWarn',
      'IconLocate',
      'IconBuildings',
      'IconUser',
      'IconUsers',
      'IconUserPlus',
      'IconShare',
      'IconLogs',
      'IconCalculator',
      'IconRupee',
      'IconDashboard',
      'IconHome',
      'IconCrosshair',
      'IconDiamond',
      'IconSmartphone',
      'IconTeamPlan',
      'IconDoc',
    ].map((name) => [name, name]),
  ),
)

const { MANAGE_LINKS } = await import('../manage-links')
const { mayOpenAdminPath, readOnlyNavFor, READ_ONLY_PAGES } = await import('../roles')

const user = (role, canManageFiber = false) => ({ role, canManageFiber })

describe('MANAGE_LINKS for a manager', () => {
  it("shows a manager's grid only their team and the fiber pages", () => {
    const hrefs = MANAGE_LINKS.filter((l) => !l.adminOnly).map((l) => l.href)
    expect(hrefs.sort()).toEqual(
      ['/admin/users', '/admin/fiber', '/admin/pops', '/admin/closures', '/admin/splitters'].sort(),
    )
  })

  it('opens every link the grid offers a ticked manager', () => {
    const ticked = user('MANAGER', true)
    for (const l of MANAGE_LINKS.filter((link) => !link.adminOnly)) {
      expect(mayOpenAdminPath(ticked, l.href)).toBe(true)
    }
  })
})

describe('MANAGE_LINKS for READ_ONLY', () => {
  it('has an existing link for every admin page it may open', () => {
    const all = MANAGE_LINKS.map((l) => l.href)
    for (const href of readOnlyNavFor({ role: 'READ_ONLY' })) expect(all).toContain(href)
  })
  it('nav picks exclude users, attendance, tracking, customers, system logs', () => {
    const picked = MANAGE_LINKS.filter((l) => readOnlyNavFor({ role: 'READ_ONLY' }).includes(l.href)).map((l) => l.href)
    expect(picked).toContain('/admin/network-alerts')
    for (const h of ['/admin/users', '/admin/attendance', '/tracking', '/customers', '/admin/system-logs']) {
      expect(picked).not.toContain(h)
    }
    expect(picked.every((h) => READ_ONLY_PAGES.includes(h))).toBe(true)
  })
})
