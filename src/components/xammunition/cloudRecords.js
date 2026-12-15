// A document contains one completed exam, one GMAT practice day, or one exam's reviews.
export function cloudRecords(data) {
  return new Map([
    ...data.exams.map((record) => ['exam:' + record.sessionId, { kind: 'exam', record }]),
    ...['cr', 'rc', 'reviews'].flatMap((kind) => Object.entries(data[kind] ?? {}).map(([key, record]) => [
      kind + ':' + key, { kind, key, record },
    ])),
  ])
}

function combine(kind, remote, local) {
  if (!remote) return local
  if (!local || kind === 'exam') return remote

  let merged = remote
  for (const [id, value] of Object.entries(local)) {
    const stored = remote[id]
    let selected = stored
    if (kind === 'reviews' && stored) {
      const first = value.firstRevealedAt
      if (first && (!stored.firstRevealedAt || first < stored.firstRevealedAt)) selected = { ...stored, firstRevealedAt: first }
    } else if (stored === undefined ||
      (value?.editUntil === stored?.editUntil && (value?.editedAt ?? 0) > (stored?.editedAt ?? 0))) {
      selected = value
    }
    if (selected !== stored) {
      if (merged === remote) merged = { ...remote }
      merged[id] = selected
    }
  }
  return merged
}

export function mergeCloudRecord(remote, local) {
  if (!remote || !local) return remote ?? local
  const record = combine(local.kind, remote.record, local.record)
  return record === remote.record ? remote : { ...remote, record }
}

export function pendingCloudRecords(local, remote) {
  return [...cloudRecords(local)].filter(([id, entry]) => mergeCloudRecord(remote.get(id), entry) !== remote.get(id))
}

function sameRecord(left, right) {
  return left === right || JSON.stringify(left) === JSON.stringify(right)
}

export function applyCloudRecords(local, remote) {
  let result = local
  const exams = new Map(local.exams.map((exam) => [exam.sessionId, exam]))
  let examsChanged = false
  for (const entry of remote.values()) {
    const current = entry.kind === 'exam' ? exams.get(entry.record.sessionId) : result[entry.kind]?.[entry.key]
    const next = combine(entry.kind, entry.record, current)
    if (sameRecord(current, next)) continue
    if (entry.kind === 'exam') {
      exams.set(entry.record.sessionId, next)
      examsChanged = true
    } else {
      result = { ...result, [entry.kind]: { ...result[entry.kind], [entry.key]: next } }
    }
  }
  return examsChanged
    ? { ...result, exams: [...exams.values()].sort((a, b) => b.completedAt.localeCompare(a.completedAt)) }
    : result
}
