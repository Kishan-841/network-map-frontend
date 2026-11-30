'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { apiClient } from '@/lib/api-client'
import { useAuthStore } from '@/stores/auth-store'
import { canSeeFieldToday } from '@/lib/roles'

export const TODAY_HREF = '/today'
const EVERY_MS = 2 * 60_000

// One request shared by the sidebar and the bottom bar (both mount at once).
let shared = { key: null, promise: null }

/**
 * How many things wait on the Today page (approvals + stale field work) — the count on its nav
 * link. Asked on each page change and every 2 minutes while the tab is visible: one light call.
 */
export function useFieldTodayBadge() {
  const user = useAuthStore((s) => s.user)
  const enabled = canSeeFieldToday(user?.role)
  const pathname = usePathname()
  const [count, setCount] = useState(0)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!enabled) return undefined
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') setTick((t) => t + 1)
    }, EVERY_MS)
    return () => clearInterval(id)
  }, [enabled])

  useEffect(() => {
    if (!enabled) return undefined
    const key = `${user?.id}|${pathname}|${tick}`
    if (shared.key !== key) {
      shared = { key, promise: apiClient.get('/field-today/badge').then((res) => res.data.data.count) }
    }
    let alive = true
    shared.promise.then(
      (n) => alive && setCount(n),
      () => alive && setCount(0),
    )
    return () => {
      alive = false
    }
  }, [enabled, user?.id, pathname, tick])

  return enabled ? count : 0
}
