import { useEffect, useReducer, useRef, useState } from 'react'
import { doc, onSnapshot, runTransaction, setDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { useLocalStorage } from './useLocalStorage'
import { editTrackingRecord, isTrackingLocked } from '../utils/tracking'

const empty = { missions: {}, records: [], pending: null }

function mergeDay(day, patch) {
  const merged = { ...day, ...patch }
  for (const field of ['pyqAnswers', 'pyqTimers']) {
    if (patch[field]) merged[field] = { ...day?.[field], ...patch[field] }
  }
  return merged
}

function mergeMissions(missions, changes) {
  const result = { ...missions }
  for (const [day, patch] of Object.entries(changes ?? {})) {
    result[day] = mergeDay(result[day], patch)
  }
  return result
}

function resolveCompletion(day, patch) {
  if (!Object.hasOwn(patch, 'completed') || day?.completed === undefined) return patch
  const { completed, completionEditUntil, completionEditedAt, ...rest } = patch
  const existing = { value: day.completed, editUntil: day.completionEditUntil }
  if (isTrackingLocked(existing, completionEditedAt) || day.completionEditedAt > completionEditedAt) return rest
  return {
    ...rest,
    completed,
    completionEditedAt,
    completionEditUntil: day.completionEditUntil > completionEditedAt
      ? Math.min(day.completionEditUntil, completionEditUntil)
      : completionEditUntil,
  }
}

async function saveProgress(uid, pending) {
  const ref = doc(db, 'users', uid)
  const changes = { lastUpdated: new Date().toISOString() }
  if (pending.missions) changes.cat2027MissionState = pending.missions
  if (pending.records) changes.warRoomRecords = pending.records

  if (!Object.values(pending.missions ?? {}).some((patch) => Object.hasOwn(patch, 'completed'))) {
    await setDoc(ref, changes, { merge: true })
    return null
  }

  // Reconcile with the account's current lock before accepting a completion
  // edit from an older browser tab or another device.
  return runTransaction(db, async (transaction) => {
    if (auth.currentUser?.uid !== uid) throw new Error('Account changed during progress sync.')
    const snapshot = await transaction.get(ref)
    const serverMissions = snapshot.data()?.cat2027MissionState ?? {}
    const accepted = Object.fromEntries(Object.entries(pending.missions).flatMap(([day, patch]) => {
      const resolved = resolveCompletion(serverMissions[day], patch)
      return Object.keys(resolved).length ? [[day, resolved]] : []
    }))
    if (Object.keys(accepted).length) changes.cat2027MissionState = accepted
    else delete changes.cat2027MissionState
    transaction.set(ref, changes, { merge: true })
    return mergeMissions(serverMissions, accepted)
  })
}

export function useAccountProgress(uid) {
  // The workspace is remounted when its account changes. Never import an
  // unscoped cache because it may hold progress from a different account.
  const scope = uid === undefined ? 'loading' : uid === null ? 'guest' : 'user:' + uid
  const [progress, setProgress] = useLocalStorage('roar-progress-cat-2027:' + scope, empty)
  const [syncError, setSyncError] = useState(false)
  const pending = progress.pending
  const writeQueue = useRef(Promise.resolve())
  const [connectionVersion, retrySync] = useReducer((version) => version + 1, 0)

  useEffect(() => {
    if (!uid) return
    window.addEventListener('online', retrySync)
    return () => window.removeEventListener('online', retrySync)
  }, [uid])

  useEffect(() => {
    if (!uid) return
    let active = true
    const stop = onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, (snapshot) => {
      if (!active || auth.currentUser?.uid !== uid || snapshot.metadata.fromCache) return
      const remote = snapshot.data()
      setProgress((current) => ({
        ...current,
        missions: remote?.cat2027MissionState ?? {},
        records: remote?.warRoomRecords ?? [],
      }))
      setSyncError(false)
    }, () => {
      if (active && auth.currentUser?.uid === uid) setSyncError(true)
    })
    return () => {
      active = false
      stop()
    }
  }, [uid, setProgress])

  useEffect(() => {
    if (!uid || auth.currentUser?.uid !== uid || !pending) return
    let active = true
    const write = writeQueue.current.then(() => {
      if (!active || auth.currentUser?.uid !== uid) return null
      return saveProgress(uid, pending)
    })
    writeQueue.current = write.catch(() => {})
    write
      .then((syncedMissions) => {
        if (!active || auth.currentUser?.uid !== uid) return
        setProgress((current) => current.pending !== pending ? current : {
          missions: syncedMissions ?? mergeMissions(current.missions, pending.missions),
          records: pending.records ?? current.records,
          pending: null,
        })
        setSyncError(false)
      })
      .catch(() => {
        if (active && auth.currentUser?.uid === uid) setSyncError(true)
      })

    return () => { active = false }
  }, [uid, pending, connectionVersion, setProgress])

  function canEdit() {
    return uid !== undefined && (auth.currentUser?.uid ?? null) === uid
  }

  function updateMission(day, patch) {
    if (!canEdit()) return
    const now = Date.now()
    setProgress((current) => {
      const existing = mergeDay(current.missions[day], current.pending?.missions?.[day] ?? {})
      let nextPatch = patch
      if (Object.hasOwn(patch, 'completed')) {
        const previous = { value: existing.completed, editUntil: existing.completionEditUntil }
        const next = editTrackingRecord(previous, patch.completed, now)
        if (next === previous) return current
        nextPatch = { ...patch, completed: next.value, completionEditUntil: next.editUntil, completionEditedAt: now }
      }
      const days = { [day]: nextPatch }
      return uid ? {
        ...current,
        pending: { ...current.pending, missions: mergeMissions(current.pending?.missions, days) },
      } : { ...current, missions: mergeMissions(current.missions, days) }
    })
  }

  function updateRecords(update) {
    if (!canEdit()) return
    setProgress((current) => {
      const records = update(current.pending?.records ?? current.records)
      return uid ? { ...current, pending: { ...current.pending, records } } : { ...current, records }
    })
  }

  return {
    missionState: pending?.missions ? mergeMissions(progress.missions, pending.missions) : progress.missions,
    warRoomRecords: pending?.records ?? progress.records,
    syncError,
    updateMission,
    updateRecords,
  }
}
