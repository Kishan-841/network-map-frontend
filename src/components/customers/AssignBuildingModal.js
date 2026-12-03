'use client'

import { useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import BuildingSearch from '@/components/fiber/BuildingSearch'

/**
 * Put a customer under one of our buildings (spec 2026-12-03-synnefo-all-customers). Synnefo's own building name and the
 * address are shown as the hint; search lists only buildings the user may see. The nightly Synnefo pull never changes a
 * building once it is set.
 */
export function AssignBuildingModal({ customer, onClose, onSaved }) {
  const [picked, setPicked] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const moving = Boolean(customer.building)

  async function save() {
    if (!picked) return
    setSaving(true)
    setError(null)
    try {
      await apiClient.patch(`/customers/${customer.id}/building`, { buildingId: picked.id })
      onSaved(picked)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save the building'))
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={moving ? 'Change building' : 'Add to building'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!picked}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="rounded-btn bg-paper px-3 py-2 text-sm">
          {customer.synnefoBuilding && (
            <div className="flex gap-2">
              <dt className="text-muted">Synnefo says</dt>
              <dd className="font-medium text-ink">{customer.synnefoBuilding}</dd>
            </div>
          )}
          {customer.address && (
            <div className="flex gap-2">
              <dt className="text-muted">Address</dt>
              <dd className="text-ink">{customer.address}</dd>
            </div>
          )}
          {moving && (
            <div className="flex gap-2">
              <dt className="text-muted">Now in</dt>
              <dd className="text-ink">{customer.building.buildingName}</dd>
            </div>
          )}
        </dl>
        {picked ? (
          <div className="flex items-center justify-between gap-3 rounded-btn border border-line px-3 py-2">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{picked.buildingName}</p>
              <p className="line-clamp-1 text-xs text-muted">{[picked.zone?.name, picked.formattedAddress].filter(Boolean).join(' · ')}</p>
            </div>
            <Button variant="secondary" onClick={() => setPicked(null)} disabled={saving}>
              Change
            </Button>
          </div>
        ) : (
          <BuildingSearch id="assign-building-search" label="Which building?" onPick={setPicked} autoFocus />
        )}
        {moving && <p className="text-xs text-muted">Moving clears the wing — pick it again on the new building.</p>}
        {error && <p className="text-sm font-medium text-bad">{error}</p>}
      </div>
    </Modal>
  )
}
