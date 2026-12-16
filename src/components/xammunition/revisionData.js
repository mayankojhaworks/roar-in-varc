import { questionList } from './questionBank'
import { questionCategory, sessionRows, timingTarget } from './diagnostics'

export const revisionBuckets = {
  repeated: 'Repeatedly incorrect',
  pending: 'Wrong or skipped · awaiting practice',
  slow: 'Correct but slow',
  unstable: 'Inconsistent results',
  retention: 'Due for a retention check',
}
const day = 86400000

export function buildRevisionQueue(exams, reviews = {}, now = Date.now()) {
  const entries = new Map()
  for (const session of exams) {
    const sessionReviews = reviews[session.sessionId] ?? {}
    const rows = sessionRows(questionList(session.ids), session)
    for (const row of rows) {
      const { question, ref, category, outcome, seconds, target } = row
      const record = entries.get(ref) ?? { ref, question, category, attempts: [], reasons: new Set() }
      const review = sessionReviews[question.id]
      record.attempts.push({ outcome, seconds, target, at: session.completedAt, type: 'session' })
      for (const attempt of review?.reattempts ?? []) {
        record.attempts.push({ ...attempt, target: timingTarget(question, true) })
      }
      for (const reason of review?.mistakes ?? []) record.reasons.add(reason)
      entries.set(ref, record)
    }
  }

  for (const record of entries.values()) {
    record.attempts.sort((a, b) => a.at.localeCompare(b.at))
    const latest = record.attempts.at(-1)
    const testing = record.attempts.filter((item) => item.type !== 'revision')
    const recent = testing.slice(-3)
    const mistakes = recent.filter(({ outcome }) => outcome === 'wrong').length
    const wasWeak = record.attempts.some(({ outcome }) => outcome !== 'correct')
    const age = (now - Date.parse(latest.at)) / day
    const independentCorrect = testing.filter(({ outcome }) => outcome === 'correct')
    const lastTwo = independentCorrect.slice(-2)
    const spacedConfirmation = lastTwo.length === 2 && recent.slice(-2).every(({ outcome }) => outcome === 'correct') &&
      Date.parse(lastTwo[1].at) - Date.parse(lastTwo[0].at) >= 7 * day
    const buckets = []
    if (latest.outcome === 'wrong' && mistakes >= 2) buckets.push('repeated')
    if (latest.outcome !== 'correct') buckets.push('pending')
    if (latest.outcome === 'correct' && latest.target !== null && latest.seconds > latest.target) buckets.push('slow')
    if (!spacedConfirmation && recent.some(({ outcome }) => outcome === 'correct') && recent.some(({ outcome }) => outcome === 'wrong')) buckets.push('unstable')
    if (latest.outcome === 'correct' && wasWeak && age >= 7 && !spacedConfirmation) buckets.push('retention')
    record.latest = latest
    record.buckets = buckets
    record.mistakes = mistakes
  }
  const priorities = Object.keys(revisionBuckets)
  const rank = (item) => item.buckets.length ? priorities.indexOf(item.buckets[0]) : priorities.length
  return [...entries.values()].sort((a, b) =>
    rank(a) - rank(b) || b.mistakes - a.mistakes ||
    a.latest.at.localeCompare(b.latest.at) || a.ref.localeCompare(b.ref))
}

export function revisionIds(refs) {
  const groups = new Map()
  for (const question of questionList(refs)) {
    if (!groups.has(question.set.id)) groups.set(question.set.id, new Set())
    groups.get(question.set.id).add(question.number)
  }
  return [...groups].flatMap(([id, numbers]) => [...numbers].sort((a, b) => a - b).map((number) => id + '#' + number))
}

export function categoryProgress(exams) {
  const history = new Map()
  const seen = new Set()
  for (const session of exams.slice().sort((a, b) => a.completedAt.localeCompare(b.completedAt))) {
    const current = new Map()
    for (const row of sessionRows(questionList(session.ids), session)) {
      const repeated = seen.has(row.ref)
      if (row.outcome === 'skipped') continue
      seen.add(row.ref)
      if (session.type === 'revision') continue
      const stats = current.get(row.category) ?? { attempted: 0, correct: 0 }
      const total = history.get(row.category) ?? {
        samples: [], first: { attempted: 0, correct: 0 }, repeats: { attempted: 0, correct: 0 },
      }
      const kind = repeated ? total.repeats : total.first
      stats.attempted++
      kind.attempted++
      if (row.outcome === 'correct') {
        stats.correct++
        kind.correct++
      }
      current.set(row.category, stats)
      history.set(row.category, total)
    }
    for (const [category, sample] of current) {
      if (sample.attempted < 3) continue
      const { samples } = history.get(category)
      samples.push(sample)
      if (samples.length > 5) samples.shift()
    }
  }
  return history
}

export function allCategories(entries) {
  return [...new Set(entries.map(({ question }) => questionCategory(question)))].sort()
}
