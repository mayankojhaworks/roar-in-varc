import { questionList } from './questionBank'

export const outcomes = { correct: 'Correct', wrong: 'Wrong', skipped: 'Skipped' }

export function clock(seconds) {
  if (!Number.isFinite(seconds)) return 'Not recorded'
  const value = Math.max(0, Math.floor(seconds))
  return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0')
}

export function originalAnswer(session, question) {
  return session.questions?.[question.id]?.answer ?? question.answer
}

export function outcomeFor(answer, key) {
  return !answer ? 'skipped' : answer === key ? 'correct' : 'wrong'
}

export function buildAttemptIndex(exams, reviews = {}) {
  const history = new Map()
  function add(id, attempt) {
    if (!history.has(id)) history.set(id, [])
    history.get(id).push(attempt)
  }

  for (const session of exams) {
    const seen = new Set()
    for (const question of questionList(session.ids)) {
      if (seen.has(question.id)) continue
      seen.add(question.id)
      const answer = session.answers?.[question.id] ?? null
      const key = originalAnswer(session, question)
      add(question.id, {
        id: session.sessionId, at: session.completedAt, type: 'session', answer,
        seconds: session.times?.[question.id], outcome: outcomeFor(answer, key),
      })
      for (const reattempt of reviews[session.sessionId]?.[question.id]?.reattempts ?? []) {
        add(question.id, reattempt)
      }
    }
  }

  for (const list of history.values()) {
    list.sort((a, b) => a.at.localeCompare(b.at))
    let sessionCount = 0
    for (const attempt of list) {
      if (attempt.type === 'session') {
        attempt.label = sessionCount ? 'Repeat session' : 'First recorded session'
        sessionCount++
      }
    }
  }
  return history
}

export function firstReveal(reviews, questionId) {
  return Object.values(reviews ?? {}).reduce((earliest, session) => {
    const at = session[questionId]?.firstRevealedAt
    return at && (!earliest || at < earliest) ? at : earliest
  }, null)
}

export function describeExposure(list = []) {
  if (!list.length) return 'Never attempted'
  const latest = list.at(-1)
  if (latest.outcome === 'wrong') return 'Previously wrong'
  if (latest.outcome === 'skipped') return 'Previously skipped'
  const sessions = list.filter((item) => item.type === 'session')
  if (sessions.length > 1 && sessions.every((item) => item.outcome === 'correct')) return 'Consistently correct'
  return 'Previously attempted'
}
