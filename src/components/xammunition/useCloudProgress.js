import { useEffect, useReducer, useRef, useState } from 'react'
import { collection, doc, onSnapshot, runTransaction } from 'firebase/firestore'
import { auth, db } from '../../firebase'
import { applyCloudRecords, mergeCloudRecord, pendingCloudRecords } from './cloudRecords'

function progressCollection(uid) {
  return collection(db, 'users', uid, 'xammunition')
}

async function saveRecord(uid, id, entry) {
  const ref = doc(progressCollection(uid), id)
  return runTransaction(db, async (transaction) => {
    if (auth.currentUser?.uid !== uid) throw new Error('The active account changed.')
    const snapshot = await transaction.get(ref)
    const existing = snapshot.data()
    if (auth.currentUser?.uid !== uid) throw new Error('The active account changed.')
    const next = mergeCloudRecord(existing, entry)
    if (next !== existing) transaction.set(ref, next)
  })
}

export function useCloudProgress(uid, data, update) {
  const [remote, setRemote] = useState(null)
  const [readError, setReadError] = useState(false)
  const [writeError, setWriteError] = useState(false)
  const [connection, retryConnection] = useReducer((value) => value + 1, 0)
  const [writeComplete, wakeWriter] = useReducer((value) => value + 1, 0)
  const writing = useRef(false)
  const mounted = useRef(false)

  useEffect(() => {
    if (!uid) return
    mounted.current = true
    function onOnline() {
      setWriteError(false)
      retryConnection()
    }
    window.addEventListener('online', onOnline)
    return () => {
      mounted.current = false
      window.removeEventListener('online', onOnline)
    }
  }, [uid])

  useEffect(() => {
    if (!uid) return
    let listening = true
    const stop = onSnapshot(progressCollection(uid), { includeMetadataChanges: true }, (snapshot) => {
      if (!listening || auth.currentUser?.uid !== uid) return
      if (snapshot.metadata.fromCache) {
        setReadError(true)
        return
      }
      const records = new Map(snapshot.docs.map((record) => [record.id, record.data()]))
      update((local) => applyCloudRecords(local, records))
      setRemote(records)
      setReadError(false)
    }, () => {
      if (listening) setReadError(true)
    })
    return () => {
      listening = false
      stop()
    }
  }, [uid, update, connection])

  const pending = remote ? pendingCloudRecords(data, remote).length : 0
  useEffect(() => {
    if (!uid || !remote || !pending || writing.current || readError || writeError) return
    const start = window.setTimeout(async () => {
      if (writing.current || auth.currentUser?.uid !== uid) return
      writing.current = true
      try {
        const changes = pendingCloudRecords(data, remote)
        for (let i = 0; i < changes.length && mounted.current && auth.currentUser?.uid === uid; i += 8) {
          const batch = await Promise.allSettled(changes.slice(i, i + 8).map(([id, entry]) => saveRecord(uid, id, entry)))
          if (batch.some((result) => result.status === 'rejected')) throw new Error('Some progress could not sync.')
        }
      } catch {
        if (mounted.current) setWriteError(true)
      } finally {
        writing.current = false
        if (mounted.current) wakeWriter()
      }
    }, 250)
    return () => window.clearTimeout(start)
  }, [uid, data, remote, pending, readError, writeError, writeComplete])

  function retry() {
    setReadError(false)
    setWriteError(false)
    retryConnection()
  }

  const status = !uid ? null : readError || writeError ? 'unavailable' : !remote || pending ? 'syncing' : 'synced'
  return { status, retry }
}
