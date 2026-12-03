import { describe, it, expect } from 'vitest'
import { syncRunSummary } from '../customer-sync'

const NOW = new Date('2026-12-03T10:00:00+05:30')

describe('syncRunSummary', () => {
  it('never ran', () => {
    expect(syncRunSummary(null, NOW).text).toBe('Not fetched yet')
  })
  it('queued and running show progress', () => {
    expect(syncRunSummary({ status: 'QUEUED' }, NOW).text).toBe('Waiting to start…')
    expect(syncRunSummary({ status: 'RUNNING', pagesDone: 120, pagesTotal: 684 }, NOW).text).toBe('Reading Synnefo… page 120 of 684')
  })
  it('done: counts, and the delete note when deletes were skipped', () => {
    const s = syncRunSummary(
      {
        status: 'DONE',
        finishedAt: '2026-12-03T03:21:00+05:30',
        createdCount: 120,
        updatedCount: 4300,
        report: { breakdown: { deleted: 3, noBuilding: 15000 }, deleteSkipped: 'Synnefo changed during the read' },
      },
      NOW,
    )
    expect(s.text).toBe('Last fetched 3 Dec, 3:21 am · 120 new · 4,300 updated · 3 removed · 15,000 without a building')
    expect(s.note).toBe('Synnefo changed during the read')
  })
  it('failed shows the reason in red', () => {
    expect(syncRunSummary({ status: 'FAILED', finishedAt: '2026-12-03T03:05:00+05:30', error: 'Synnefo login failed' }, NOW)).toMatchObject({
      text: 'Last fetch failed 3 Dec, 3:05 am — Synnefo login failed',
      tone: 'bad',
    })
  })
})
