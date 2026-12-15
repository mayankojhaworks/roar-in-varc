export function createDraft(ids, questions, type, limit, startedAt) {
  return {
    schemaVersion: 2, sessionId: crypto.randomUUID(), type, telemetry: 'complete',
    startedAt: new Date(startedAt).toISOString(), ids, questions, limit,
    index: 0, answers: {}, firstAnswers: {}, flags: {}, times: {}, elapsed: 0,
    visits: [], events: [],
  }
}

export function openVisit(run, index, questionId, now) {
  return {
    ...run, index, visitClockAt: now,
    visits: [...run.visits, { questionId, enteredAt: new Date(now).toISOString(), elapsedAtEntry: run.elapsed, seconds: 0 }],
  }
}

export function elapsedAt(run, now) {
  const elapsed = run.elapsed + Math.max(0, now - run.visitClockAt) / 1000
  return run.limit ? Math.min(elapsed, run.limit) : elapsed
}

export function recordTime(run, now) {
  const visit = run.visits.at(-1)
  const elapsed = elapsedAt(run, now)
  const seconds = elapsed - run.elapsed
  return {
    ...run, elapsed, visitClockAt: now,
    visits: [...run.visits.slice(0, -1), { ...visit, seconds: visit.seconds + seconds }],
    times: { ...run.times, [visit.questionId]: (run.times[visit.questionId] ?? 0) + seconds },
  }
}

export function recordResponse(run, questionId, value, now) {
  const previous = run.answers[questionId] ?? null
  if (previous === value) return run
  const saved = recordTime(run, now)
  const answers = { ...saved.answers }
  if (value) answers[questionId] = value
  else delete answers[questionId]
  const firstAnswers = value && !saved.firstAnswers[questionId] && saved.telemetry === 'complete'
    ? { ...saved.firstAnswers, [questionId]: value }
    : saved.firstAnswers
  return {
    ...saved, answers, firstAnswers,
    events: [...saved.events, { type: 'answer', questionId, previous, value, elapsed: saved.elapsed }],
  }
}

export function recordFlag(run, questionId, now) {
  const saved = recordTime(run, now)
  const value = !saved.flags[questionId]
  return {
    ...saved, flags: { ...saved.flags, [questionId]: value },
    events: [...saved.events, { type: 'flag', questionId, value, elapsed: saved.elapsed }],
  }
}
