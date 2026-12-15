export const TRACKING_EDIT_MS = 10_000

export function trackingValue(record) {
  return record && typeof record === 'object' && Object.hasOwn(record, 'editUntil')
    ? record.value
    : record
}

export function isTrackingLocked(record, now) {
  const value = trackingValue(record)
  return value != null && value !== false && !(record?.editUntil > now)
}

export function editTrackingRecord(record, value, now) {
  if (isTrackingLocked(record, now)) return record
  return { value, editUntil: record?.editUntil > now ? record.editUntil : now + TRACKING_EDIT_MS }
}

export function accuracyTone(percent) {
  if (percent == null) return undefined
  if (percent >= 80) return 'correct'
  if (percent < 50) return 'wrong'
  return 'partial'
}
