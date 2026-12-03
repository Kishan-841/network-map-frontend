/**
 * POP maintenance on the web (spec docs/superpowers/specs/2026-11-27-technicians-03-pop-maintenance-design.md).
 * Pure, unit-tested.
 */
export const MAINTENANCE_ITEMS = [
  { key: 'RACK', label: 'Rack' },
  { key: 'SWITCH', label: 'Switch' },
  { key: 'MIKROTIK', label: 'MikroTik' },
  { key: 'OLT', label: 'OLT' },
  { key: 'FMS', label: 'FMS (patch panel)' },
  { key: 'PATCH_CORD_LABELS', label: 'Patch-cord labelling' },
  { key: 'CASSETTE_SPLITTER', label: 'Cassette / splitter' },
]

export const MAINTENANCE_STATUS = {
  DRAFT: { text: 'In progress', chip: 'bg-warn-tint text-warn' },
  SUBMITTED: { text: 'Waiting for approval', chip: 'bg-warn-tint text-warn' },
  APPROVED: { text: 'Approved', chip: 'bg-ok-tint text-ok' },
  REJECTED: { text: 'Rejected', chip: 'bg-bad-tint text-bad' },
}

/** What the admin may do: approve from SUBMITTED or (after sorting it out) REJECTED; reject only SUBMITTED. */
export const canDecide = (status) => ({
  approve: status === 'SUBMITTED' || status === 'REJECTED',
  reject: status === 'SUBMITTED',
})

/** Up to 3 photos per item per phase (owner, 3 Dec 2026). */
export const PHOTOS_PER_SLOT = 3

/** Every photo of one item and phase, in the order the server gives (oldest first). */
export const slotPhotos = (photos, item, phase) => (photos ?? []).filter((p) => p.item === item && p.phase === phase)
