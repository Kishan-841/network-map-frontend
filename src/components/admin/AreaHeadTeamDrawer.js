'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { EmptyBox, SideDrawer, SkeletonRows, StatusPill } from '@/components/field/FieldParts'
import { IconUsers } from '@/components/ui/icons'
import { STATE_TEXT, istMonth, istTime, istToday, stateTone } from '@/lib/attendance'

/**
 * An area head's team (owner, 30 Nov 2026): each technician with their zones, today's
 * attendance and this month's power jobs. Opened from the Users page.
 */
export function AreaHeadTeamDrawer({ head, team, onClose }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    let alive = true
    Promise.all([apiClient.get('/attendance/team', { params: { date: istToday() } }), apiClient.get('/power-jobs/report', { params: { month: istMonth() } })])
      .then(([att, rep]) => {
        if (!alive) return
        setData({
          day: new Map(att.data.data.rows.map((r) => [r.user.id, r])),
          jobs: new Map(rep.data.data.byPerson.map((p) => [p.id, p])),
        })
      })
      .catch((err) => alive && setError(getApiErrorMessage(err, 'Could not load the team')))
    return () => {
      alive = false
    }
  }, [])

  return (
    <SideDrawer open onClose={onClose} title={head.name} subtitle={`Area head · ${team.length} technician${team.length === 1 ? '' : 's'}`}>
      {head.assignedZones?.length ? (
        <p className="text-sm text-muted">
          Zones: <span className="text-ink">{head.assignedZones.map((z) => z.name).join(', ')}</span>
        </p>
      ) : null}
      {team.length === 0 ? (
        <EmptyBox icon={IconUsers} title="No technicians yet" body="Create a technician on Users and pick this area head." />
      ) : error ? (
        <p className="text-sm text-bad">{error}</p>
      ) : !data ? (
        <SkeletonRows rows={team.length} />
      ) : (
        <ul className="space-y-3">
          {team.map((t) => {
            const day = data.day.get(t.id)
            const jobs = data.jobs.get(t.id)
            return (
              <li key={t.id} className="rounded-card bg-card p-4 shadow-soft">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold">
                      {t.name}
                      {!t.isActive ? <span className="ml-2 text-xs font-normal text-bad">inactive</span> : null}
                    </p>
                    <p className="truncate text-sm text-muted">{t.email}</p>
                    {t.assignedZones?.length ? <p className="mt-0.5 truncate text-xs text-faint">Zones: {t.assignedZones.map((z) => z.name).join(', ')}</p> : null}
                  </div>
                  {day ? <StatusPill tone={stateTone(day.state)}>{STATE_TEXT[day.state] ?? day.state}</StatusPill> : null}
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted">Started</dt>
                    <dd className="font-medium tabular-nums">{day?.startedAt ? istTime(day.startedAt) : '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Ended</dt>
                    <dd className="font-medium tabular-nums">{day?.endedAt ? istTime(day.endedAt) : '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Power jobs (month)</dt>
                    <dd className="font-medium tabular-nums">
                      {jobs ? `${jobs.done} done${jobs.open ? ` · ${jobs.open} open` : ''}` : '0'}
                    </dd>
                  </div>
                </dl>
              </li>
            )
          })}
        </ul>
      )}
      <Link href="/admin/attendance" className="inline-block text-sm font-medium text-fiber hover:underline">
        Open attendance →
      </Link>
    </SideDrawer>
  )
}
