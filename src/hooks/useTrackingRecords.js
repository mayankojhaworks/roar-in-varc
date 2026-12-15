import { useEffect, useRef, useState } from 'react'
import { editTrackingRecord, trackingValue } from '../utils/tracking'

function readRecords(key, fallback) {
  try {
    const saved = window.localStorage.getItem(key)
    return saved === null ? fallback : JSON.parse(saved)
  } catch {
    return fallback
  }
}

export function useTrackingRecords(key) {
  const [records, setRecords] = useState(() => readRecords(key, {}))
  const latest = useRef(records)
  const storageFailed = useRef(false)

  useEffect(() => {
    const sync = (event) => {
      if (event.storageArea !== window.localStorage || (event.key !== key && event.key !== null)) return
      if (storageFailed.current) return
      latest.current = readRecords(key, {})
      setRecords(latest.current)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  function save(day, id, value) {
    const previous = storageFailed.current ? latest.current : readRecords(key, latest.current)
    const current = previous[day]?.[id]
    const next = editTrackingRecord(current, typeof value === 'function' ? value(trackingValue(current)) : value, Date.now())
    if (current === next) return
    const updated = { ...previous, [day]: { ...previous[day], [id]: next } }
    latest.current = updated
    try {
      window.localStorage.setItem(key, JSON.stringify(updated))
      storageFailed.current = false
    } catch {
      storageFailed.current = true
    }
    setRecords(updated)
  }

  return [records, save]
}
