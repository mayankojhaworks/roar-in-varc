import { useCallback, useEffect, useRef, useState } from 'react'

const prefix = 'roar-xammunition'
const legacyOwnerKey = prefix + '-legacy-owner'
const schemaVersion = 2

function read(key, fallback) {
  const value = localStorage.getItem(key)
  return value === null ? fallback : JSON.parse(value)
}

function emptyStore() {
  return { schemaVersion, exams: [], draft: null, cr: {}, rc: {}, reviews: {}, legacyImported: false }
}

function readStore(key) {
  const data = read(key, null)
  if (data === null) return emptyStore()
  if (data.schemaVersion !== schemaVersion) throw new Error('Unsupported Xammunition storage version')
  return data
}

function snapshot(key) {
  try {
    return { data: readStore(key), blocked: false }
  } catch {
    return { data: emptyStore(), blocked: true }
  }
}

function legacyData() {
  return {
    exams: read(prefix + '-dm-history-v1', []),
    draft: read(prefix + '-dm-draft-v1', null),
    cr: read(prefix + '-gmat-cr-v1', {}),
    rc: read(prefix + '-gmat-rc-v1', {}),
  }
}

export function hasLegacyHistory(scope) {
  try {
    const owner = localStorage.getItem(legacyOwnerKey)
    if (owner && owner !== scope) return false
    const { exams, draft, cr, rc } = legacyData()
    return Boolean(exams.length || draft || Object.keys(cr).length || Object.keys(rc).length)
  } catch {
    return false
  }
}

function mergeDays(legacy, current) {
  const merged = { ...current }
  for (const [day, records] of Object.entries(legacy)) {
    merged[day] = { ...records, ...current[day] }
  }
  return merged
}

async function legacyExam(exam) {
  const { completedAt, ids, answers } = exam
  const identity = JSON.stringify([completedAt, ids, Object.entries(answers ?? {}).sort()])
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity))
  const id = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  return { ...exam, sessionId: 'legacy-' + id, schemaVersion: 1 }
}

export function useXammunitionStore(scope) {
  const key = prefix + '-v2:' + scope
  const [initial] = useState(() => snapshot(key))
  const [data, setData] = useState(initial.data)
  const [storageError, setStorageError] = useState(initial.blocked)
  const latest = useRef(initial.data)
  const unsaved = useRef(false)

  useEffect(() => {
    function sync(event) {
      if (unsaved.current || (event.key !== key && event.key !== null)) return
      const next = snapshot(key)
      if (!next.blocked) {
        latest.current = next.data
        setData(next.data)
      }
      setStorageError(next.blocked)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  const update = useCallback((change, { requirePersistence = false } = {}) => {
    let previous = latest.current
    let canWrite = true
    try {
      const stored = readStore(key)
      if (!unsaved.current) previous = stored
    } catch {
      canWrite = false
    }
    const next = change(previous)
    if (next === previous) return false
    try {
      if (!canWrite) throw new Error('Cannot safely overwrite local progress')
      localStorage.setItem(key, JSON.stringify(next))
      unsaved.current = false
      setStorageError(false)
    } catch {
      setStorageError(true)
      // A completion must not replace an active draft until the finished record
      // has been durably saved. Other tracking keeps its existing in-memory fallback.
      if (requirePersistence) return false
      unsaved.current = true
    }
    latest.current = next
    setData(next)
    return true
  }, [key])

  async function importLegacy() {
    async function claim() {
      const owner = localStorage.getItem(legacyOwnerKey)
      if (owner && owner !== scope) return 'This browser history is already assigned to another profile.'
      const older = legacyData()
      const imported = await Promise.all(older.exams.map(legacyExam))
      const latestOwner = localStorage.getItem(legacyOwnerKey)
      if (latestOwner && latestOwner !== scope) return 'This browser history is already assigned to another profile.'
      const current = readStore(key)
      if (current.legacyImported) return ''
      const data = unsaved.current ? latest.current : current
      if (older.draft && data.draft) return 'Complete or discard the current draft before restoring the earlier one.'
      const ids = new Set(data.exams.map((exam) => exam.sessionId))
      const oldExams = imported.filter((exam) => !ids.has(exam.sessionId) && ids.add(exam.sessionId))
      const draft = older.draft ? {
        ...older.draft, sessionId: crypto.randomUUID(), schemaVersion, telemetry: 'partial',
        flags: older.draft.flags ?? {}, visits: [], events: [], firstAnswers: {},
      } : data.draft
      const merged = {
        ...data, draft,
        exams: [...data.exams, ...oldExams].sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
        cr: mergeDays(older.cr, data.cr), rc: mergeDays(older.rc, data.rc), legacyImported: true,
      }
      localStorage.setItem(legacyOwnerKey, scope)
      localStorage.setItem(key, JSON.stringify(merged))
      latest.current = merged
      unsaved.current = false
      setData(merged)
      setStorageError(false)
      return ''
    }
    try {
      if (navigator.locks) return await navigator.locks.request(legacyOwnerKey, claim)
      return await claim()
    } catch {
      return 'The browser could not restore the earlier progress. The original records are still in this browser.'
    }
  }

  return { data, update, storageError, importLegacy }
}
