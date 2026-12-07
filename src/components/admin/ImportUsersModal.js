'use client'

import { useRef, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { parseSpreadsheet, downloadCsvTemplate } from '@/lib/spreadsheet'
import { parseUserSheet, unknownRoles } from '@/lib/user-import'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { IconUpload, IconOkCircle, IconWarn } from '@/components/ui/icons'

const MAX_ROWS = 500

const ROLE_LABEL = {
  SALES_MANAGER: 'Sales manager',
  TEAM_LEADER: 'Team leader',
  SALES_EXECUTIVE: 'Sales executive',
  AREA_HEAD: 'Area head',
  TECHNICIAN: 'Technician',
}

const TEAMS = {
  sales: {
    label: 'Sales team',
    template: [
      'sales-team-template.csv',
      'Name,Email,Password,Role,Reports To\n' +
        'Asha Manager,asha@isp.local,Passw0rd1,Sales manager,\n' +
        'Ravi Leader,ravi@isp.local,Passw0rd1,Team leader,asha@isp.local\n' +
        'Neha Exec,neha@isp.local,Passw0rd1,Sales executive,ravi@isp.local\n',
    ],
  },
  technicians: {
    label: 'Technicians',
    template: [
      'technicians-template.csv',
      'Email,Password,Zone,Role,Reports To\n' +
        'ravi.patil@isp.local,Passw0rd1,"Kothrud, Baner",TL,\n' +
        'amit.shinde@isp.local,Passw0rd1,Kothrud,Technician,ravi.patil@isp.local\n' +
        'neha.more@isp.local,Passw0rd1,,Technician,ravi.patil@isp.local\n',
    ],
  },
}

/**
 * Admin bulk create from a sheet, for the sales team or the technicians (7 Dec 2026, spec
 * 2026-12-07-technician-bulk-import-design). Columns are found by header in any order (lib/user-import); the team
 * switch decides what role words mean. The server validates all-or-nothing and returns per-row errors, so nothing
 * is created unless every row is valid.
 */
export function ImportUsersModal({ onClose, onImported }) {
  const fileInputRef = useRef(null)
  const [team, setTeam] = useState('technicians')
  const [rows, setRows] = useState(null)
  const [result, setResult] = useState(null) // { created } on success
  const [rowErrors, setRowErrors] = useState(null) // [{ row, email, message }]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  function reset() {
    setRows(null)
    setResult(null)
    setRowErrors(null)
    setError(null)
    setBusy(false)
  }
  function close() {
    reset()
    onClose()
  }

  async function handleFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setRowErrors(null)
    try {
      const parsed = parseUserSheet(await parseSpreadsheet(file), team).rows
      if (parsed.length === 0) throw new Error('No data rows found in the file')
      if (parsed.length > MAX_ROWS) throw new Error(`Too many rows — up to ${MAX_ROWS} per file. Please split the file.`)
      setRows(parsed)
    } catch (err) {
      setError(err.message || 'Could not read the file')
    }
  }

  async function handleImport() {
    setBusy(true)
    setError(null)
    setRowErrors(null)
    try {
      const res = await apiClient.post('/users/bulk', {
        users: rows.map(({ name, email, password, role, reportsTo, zoneNames }) => ({
          name,
          email,
          password,
          role,
          reportsToEmail: reportsTo,
          zoneNames,
        })),
      })
      const data = res.data.data
      if (data.errors?.length) {
        setRowErrors(data.errors) // all-or-nothing: nothing was created
      } else {
        setResult(data)
        onImported()
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Import failed — please re-upload'))
    } finally {
      setBusy(false)
    }
  }

  const badRoles = rows ? unknownRoles(rows) : []
  const footer =
    rows && !result ? (
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1" onClick={reset}>
          Back
        </Button>
        <Button className="flex-1" disabled={rows.length === 0 || badRoles.length > 0} loading={busy} onClick={handleImport}>
          Create {rows.length} user{rows.length === 1 ? '' : 's'}
        </Button>
      </div>
    ) : result ? (
      <Button fullWidth onClick={close}>
        Done
      </Button>
    ) : null

  return (
    <Modal open onClose={close} title="Import users" footer={footer}>
      {/* Pick */}
      {!rows && !result && (
        <div className="flex flex-col gap-4">
          <div className="inline-flex self-start rounded-full border border-line bg-paper p-1 text-sm" role="tablist" aria-label="Which team">
            {Object.entries(TEAMS).map(([key, t]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={team === key}
                onClick={() => setTeam(key)}
                className={`rounded-full px-4 py-1.5 font-medium ${team === key ? 'bg-card text-ink shadow-soft' : 'text-muted hover:text-ink'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {team === 'technicians' ? (
            <p className="text-sm font-normal text-muted">
              Upload a .xlsx or .csv with <b>Email</b>, <b>Password</b>, <b>Role</b>, <b>Zone</b> and <b>Reports To</b>, in
              any order — names like &quot;E-mail&quot;, &quot;Designation&quot;, &quot;Zones&quot; or &quot;TL&quot; work too. Role is{' '}
              <b>TL</b> / <b>Area head</b> or <b>Technician</b>. A technician&apos;s Reports To is their TL&apos;s email or full
              name (in this file or already in the system). Zone holds one or more zone names separated by commas; a technician
              with no zone gets their TL&apos;s zones. A Name column is optional — without it the name comes from the
              email.
            </p>
          ) : (
            <p className="text-sm font-normal text-muted">
              Upload a .xlsx or .csv with <b>Name</b>, <b>Email</b>, <b>Password</b>, <b>Role</b> and <b>Reports To</b>,
              in any order. Role is <b>Sales manager</b>, <b>Team leader</b> or <b>Sales executive</b>. A team
              leader&apos;s Reports To is their sales manager&apos;s email; a sales executive&apos;s is their team
              leader&apos;s email (their manager is set automatically). A manager leaves Reports To blank. References may
              point to people in the same file or already in the system.
            </p>
          )}
          <input ref={fileInputRef} type="file" accept=".xlsx,.csv" onChange={handleFile} className="hidden" />
          <Button fullWidth onClick={() => fileInputRef.current?.click()}>
            <IconUpload className="h-4.5 w-4.5" /> Choose file
          </Button>
          <button onClick={() => downloadCsvTemplate(...TEAMS[team].template)} className="text-sm font-medium text-fiber hover:underline">
            Download CSV template
          </button>
          {error && <p className="rounded-btn bg-bad-tint px-4 py-3 text-sm font-normal text-bad">{error}</p>}
        </div>
      )}

      {/* Preview */}
      {rows && !result && (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-normal text-muted">
            <b>{rows.length}</b>
            {` row${rows.length === 1 ? '' : 's'} ready. They're created only if every row is valid.`}
          </p>
          <div className="max-h-64 overflow-auto rounded-btn border border-line">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-paper text-faint">
                <tr>
                  <th className="px-3 py-2">Person</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Zone</th>
                  <th className="px-3 py-2">Reports to</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const role = r.role
                  return (
                    <tr key={r.row}>
                      <td className="max-w-44 px-3 py-1.5">
                        <div className="truncate font-medium">{r.name || '—'}</div>
                        <div className="truncate text-muted">{r.email || <span className="text-bad">no email</span>}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5">
                        {role ? (
                          ROLE_LABEL[role]
                        ) : (
                          <span className="text-bad">{r.roleRaw || 'missing'}</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5">{r.zoneNames.join(', ') || (role === 'TECHNICIAN' ? 'TL’s zones' : '—')}</td>
                      <td className="max-w-40 truncate px-3 py-1.5">{r.reportsTo || '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {badRoles.length > 0 && (
            <p className="rounded-btn bg-bad-tint px-4 py-3 text-sm font-normal text-bad">
              {`${badRoles.join(', ')} ${badRoles.length === 1 ? "isn't a role" : "aren't roles"} for ${TEAMS[team].label}. `}
              {team === 'technicians'
                ? 'Use TL / Area head or Technician — or go Back and pick Sales team.'
                : 'Use Sales manager, Team leader or Sales executive — or go Back and pick Technicians.'}
            </p>
          )}
          {rowErrors && (
            <div className="rounded-btn bg-bad-tint/50 p-3">
              <p className="mb-1 flex items-center gap-2 text-xs font-medium text-bad">
                <IconWarn className="h-4 w-4" /> Nothing was created — fix {rowErrors.length} problem
                {rowErrors.length === 1 ? '' : 's'} and re-upload:
              </p>
              <ul className="max-h-40 overflow-y-auto text-xs font-normal text-bad">
                {rowErrors.map((e, i) => (
                  <li key={`${e.row}-${i}`}>
                    {/* The server counts uploaded rows; show the line in the sheet. */}
                    Row {rows[e.row - 1]?.row ?? e.row}
                    {e.email ? ` (${e.email})` : ''}: {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {error && <p className="rounded-btn bg-bad-tint px-4 py-3 text-sm font-normal text-bad">{error}</p>}
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <IconOkCircle className="h-5 w-5 text-fiber" />
            {result.created.length} user{result.created.length === 1 ? '' : 's'} created
          </p>
          <div className="max-h-48 overflow-y-auto rounded-btn border border-line text-xs">
            <table className="w-full text-left">
              <tbody>
                {result.created.map((u) => (
                  <tr key={u.id} className="border-b border-line/60 last:border-b-0">
                    <td className="px-3 py-1.5 font-medium">{u.name}</td>
                    <td className="px-3 py-1.5 text-muted">{u.email}</td>
                    <td className="px-3 py-1.5 text-muted">{ROLE_LABEL[u.role] ?? u.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  )
}
