import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { toQuery } from '@/lib/customer-filters'

/** True when the backend capped the CSV (axios lowercases header names). */
export const isTruncated = (headers) => String(headers?.['x-truncated'] ?? '').toLowerCase() === 'true'

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

/** A failed blob download → the API's own message when it sent one. */
async function blobError(error, fallback) {
  const blob = error.response?.data
  if (blob instanceof Blob) {
    let message = null
    try {
      message = JSON.parse(await blob.text())?.error?.message ?? null
    } catch {
      message = null
    }
    if (message) return new Error(message)
  }
  return new Error(getApiErrorMessage(error, fallback))
}

function save(blob, name) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/**
 * Download the customers the list is showing as a CSV. Sends the same filters (page left out — it
 * describes the screen, not the file). Throws a readable message on failure; with responseType
 * 'blob' an error body arrives as a Blob, so it is read back as text first.
 */
export async function exportCustomers(filters) {
  const params = toQuery({ ...filters, page: 1 })
  let response
  try {
    response = await apiClient.get('/customers/list.csv', { params, responseType: 'blob' })
  } catch (error) {
    throw await blobError(error, 'Could not download the customers')
  }
  const name = `customers-${today()}.csv`
  save(response.data, name)
  return { name, truncated: isTruncated(response.headers) }
}

/**
 * ADMIN backup (3 Dec 2026): EVERY customer as .xlsx in the upload template's columns, no filters, no cap — the file
 * "Upload Excel" reads straight back if customers ever have to be restored.
 */
export async function exportCustomerBackup() {
  let response
  try {
    response = await apiClient.get('/customers/export.xlsx', { responseType: 'blob' })
  } catch (error) {
    throw await blobError(error, 'Could not download the backup')
  }
  const name = `customers-backup-${today()}.xlsx`
  save(response.data, name)
  return { name }
}
