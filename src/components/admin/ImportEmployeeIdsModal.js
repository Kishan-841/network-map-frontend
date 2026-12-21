'use client'

import { useRef, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { parseSpreadsheet, downloadCsvTemplate } from '@/lib/spreadsheet'
import {
  EMPLOYEE_ID_TEMPLATE,
  MAX_EMPLOYEE_ID_ROWS,
  groupByOutcome,
  outcomeReason,
  parseEmployeeIdSheet,
} from '@/lib/employee-id-import'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { IconUpload } from '@/components/ui/icons'

const TONE = {
  ok: 'bg-ok-tint text-ok',
  muted: 'bg-line/60 text-muted',
  warn: 'bg-warn-tint text-warn',
  bad: 'bg-bad-tint text-bad',
}

/**
 * Admin: give every user their employee ID from a sheet of Name + Employee ID (spec
 * 2026-12-21-employee-ids-design). The server matches names to logins (same name = same person, so both logins
 * of a two-login person get the ID) and answers a preview first; Apply writes only the "set" rows.
 */
export function ImportEmployeeIdsModal({ onClose, onApplied }) {
  const fileInputRef = useRef(null)
  const [sent, setSent] = useState(null) // [{ name, employeeId }] as uploaded
  const [preview, setPreview] = useState(null) // server answer with apply:false
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  function reset() {
    setSent(null)
    setPreview(null)
    setError(null)
    setBusy(false)
  }

  async function handleFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setBusy(true)
    try {
      const parsed = parseEmployeeIdSheet(await parseSpreadsheet(file)).rows
      if (parsed.length === 0) throw new Error('No data rows found in the file')
      if (parsed.length > MAX_EMPLOYEE_ID_ROWS)
        throw new Error(`Too many rows — up to ${MAX_EMPLOYEE_ID_ROWS} per file. Please split the file.`)
      const rows = parsed.map(({ name, employeeId }) => ({ name, employeeId }))
      const res = await apiClient.post('/users/employee-ids', { rows, apply: false })
      // The server numbers rows 1..n as sent; show the line in the sheet instead.
      const data = res.data.data
      data.rows = data.rows.map((r) => ({ ...r, sheetRow: parsed[r.row - 1]?.row ?? r.row }))
      setSent(rows)
      setPreview(data)
    } catch (err) {
      setError(err.response ? getApiErrorMessage(err, 'Could not check the file') : err.message || 'Could not read the file')
    } finally {
      setBusy(false)
    }
  }

  async function apply() {
    setBusy(true)
    setError(null)
    try {
      const res = await apiClient.post('/users/employee-ids', { rows: sent, apply: true })
      const data = res.data.data
      const n = data.applied ?? 0
      onApplied(`Employee ID set on ${n} login${n === 1 ? '' : 's'}`)
      onClose()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save the employee IDs'))
      setBusy(false)
    }
  }

  const groups = preview ? groupByOutcome(preview.rows) : []
  const toSet = preview?.summary?.set ?? 0
  const footer = preview ? (
    <div className="flex gap-3">
      <Button variant="secondary" className="flex-1" onClick={reset} disabled={busy}>
        Back
      </Button>
      <Button className="flex-1" disabled={toSet === 0} loading={busy} onClick={apply}>
        {toSet === 0 ? 'Nothing to set' : `Set ${toSet} ID${toSet === 1 ? '' : 's'}`}
      </Button>
    </div>
  ) : null

  return (
    <Modal open onClose={onClose} title="Import employee IDs" footer={footer}>
      {!preview && (
        <div className="flex flex-col gap-4">
          <p className="text-sm font-normal text-muted">
            Upload a .xlsx or .csv with <b>Name</b> and <b>Employee ID</b> columns, in any order — &quot;Employee
            name&quot;, &quot;Emp ID&quot; or &quot;Employee code&quot; work too. Names are matched to users; a person with
            two logins under the same name gets the ID on both. You&apos;ll see what will change before anything is
            saved.
          </p>
          <input ref={fileInputRef} type="file" accept=".xlsx,.csv" onChange={handleFile} className="hidden" />
          <Button fullWidth loading={busy} onClick={() => fileInputRef.current?.click()}>
            <IconUpload className="h-4.5 w-4.5" /> Choose file
          </Button>
          <button onClick={() => downloadCsvTemplate(...EMPLOYEE_ID_TEMPLATE)} className="text-sm font-medium text-fiber hover:underline">
            Download CSV template
          </button>
          {error && <p className="rounded-btn bg-bad-tint px-4 py-3 text-sm font-normal text-bad">{error}</p>}
        </div>
      )}

      {preview && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {groups.map((g) => (
              <span key={g.outcome} className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[g.tone]}`}>
                {g.label}: {g.rows.length}
              </span>
            ))}
          </div>
          <p className="text-sm font-normal text-muted">
            {toSet > 0
              ? 'Only the "Will be set" rows are saved; the rest are left as they are.'
              : 'No row would change anything — fix the sheet and upload it again.'}
          </p>
          <div className="max-h-80 overflow-auto rounded-btn border border-line">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-paper text-faint">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Employee ID</th>
                  <th className="px-3 py-2">Details</th>
                </tr>
              </thead>
              {groups.map((g) => (
                <tbody key={g.outcome}>
                  <tr>
                    <th colSpan={4} className={`px-3 py-1.5 text-left font-medium ${TONE[g.tone]}`}>
                      {g.label} ({g.rows.length})
                    </th>
                  </tr>
                  {g.rows.map((r) => (
                    <tr key={`${g.outcome}-${r.row}`} className="border-b border-line/60 last:border-b-0">
                      <td className="px-3 py-1.5 text-faint">{r.sheetRow}</td>
                      <td className="max-w-40 truncate px-3 py-1.5 font-medium">{r.name || '—'}</td>
                      <td className="whitespace-nowrap px-3 py-1.5">{r.employeeId || '—'}</td>
                      <td className="px-3 py-1.5 text-muted">{outcomeReason(r)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
          {error && <p className="rounded-btn bg-bad-tint px-4 py-3 text-sm font-normal text-bad">{error}</p>}
        </div>
      )}
    </Modal>
  )
}
