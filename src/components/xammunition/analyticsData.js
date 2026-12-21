import { questionList, papers } from './questionBank'
import { sessionRows } from './diagnostics'
import { indiaDate } from './practice'

export const round = (value) => Number.isFinite(value) ? Number(value.toFixed(2)) : null

export const analyticsTypes = {
  'full-paper': 'Full paper', custom: 'Custom practice', 'single-set': 'Single set',
  'single-question': 'Single question', revision: 'Revision', unknown: 'Earlier session',
}

function points(session, outcome) {
  return session.marking?.[outcome] ?? ({ correct: 1, wrong: -0.25, skipped: 0 })[outcome]
}

export function buildAnalytics(exams, reviews = {}) {
  const prior = new Set()
  const earliestReveal = new Map()
  for (const review of Object.values(reviews)) {
    for (const [id, entry] of Object.entries(review)) {
      const at = entry.firstRevealedAt
      if (at && (!earliestReveal.has(id) || at < earliestReveal.get(id))) earliestReveal.set(id, at)
    }
  }
  return exams.slice().sort((a, b) => a.completedAt.localeCompare(b.completedAt)).map((session) => {
    const questions = [...new Map(questionList(session.ids).map((question) => [question.id, question])).values()]
    const rows = sessionRows(questions, session).map((row) => {
      const revealedAt = earliestReveal.get(row.question.id)
      return {
        ...row,
        section: row.question.set.section ?? 'DM',
        year: row.question.set.year,
        repeat: prior.has(row.question.id) || Boolean(revealedAt && revealedAt < (session.startedAt ?? session.completedAt)),
        blind: reviews[session.sessionId]?.[row.question.id]?.reattempts?.find(({ type }) => type === 'blind'),
      }
    })
    // Sessions held on this browser only. A recorded visit or response establishes exposure.
    for (const row of rows) {
      if (row.outcome !== 'skipped' || Number.isFinite(row.seconds)) prior.add(row.question.id)
    }
    const type = session.type ?? 'unknown'
    const year = rows[0]?.year
    const section = rows[0]?.section
    const expected = papers[section]?.[year]?.map((set) => set.id)
    const full = type === 'full-paper' && expected?.length === session.ids.length &&
      new Set(session.ids).size === session.ids.length && expected.every((id) => session.ids.includes(id))
    return {
      session, rows, year, section, type, attemptMode: session.attemptMode ?? 'mock', full: Boolean(full),
      day: indiaDate(Date.parse(session.completedAt)),
      freshFullPaper: Boolean(session.attemptMode !== 'practice' && full && rows.every((row) => !row.repeat)),
    }
  })
}

export function filterAnalytics(all, filters) {
  return all.flatMap((entry) => {
    if ((filters.attemptMode && filters.attemptMode !== entry.attemptMode) || (filters.type && filters.type !== entry.type) || (filters.from && entry.day < filters.from) ||
      (filters.to && entry.day > filters.to)) return []
    const rows = entry.rows.filter((row) =>
      row.section === filters.section && (!filters.year || row.year === Number(filters.year)) &&
      (!filters.category || row.category === filters.category) &&
      (!filters.exposure || (filters.exposure === 'repeat' ? row.repeat : !row.repeat)))
    if (!rows.length) return []
    const attempted = rows.filter((row) => row.outcome !== 'skipped')
    const correct = attempted.filter((row) => row.outcome === 'correct').length
    const maximum = rows.length * points(entry.session, 'correct')
    const complete = rows.length === entry.rows.length &&
      rows.length === entry.session.correct + entry.session.wrong + entry.session.skipped
    const score = complete ? entry.session.score : rows.reduce((total, row) => total + points(entry.session, row.outcome), 0)
    const opportunities = rows.filter((row) => row.outcome !== 'correct')
    const tested = opportunities.filter((row) => row.blind)
    const recovered = tested.reduce((sum, row) =>
      sum + (row.blind.outcome === 'correct' ? points(entry.session, 'correct') - points(entry.session, row.outcome) : 0), 0)
    const exposure = rows.every((row) => row.repeat) ? 'repeat' : rows.some((row) => row.repeat) ? 'mixed' : 'first'
    return [{
      ...entry, rows, score, maximum, complete, exposure,
      percent: maximum ? score / maximum * 100 : null,
      accuracy: attempted.length ? correct / attempted.length * 100 : null,
      attemptRate: attempted.length / rows.length * 100,
      recovered, covered: tested.length, opportunities: opportunities.length,
    }]
  })
}

export function timingBars(rows, groupSets) {
  if (!groupSets) return rows.map((row) => ({
    id: row.question.id, label: 'Q' + (row.index + 1), name: 'Question ' + (row.index + 1),
    seconds: row.seconds ?? null, outcome: row.outcome, question: row.question.id,
  }))
  const groups = new Map()
  for (const row of rows) {
    const { set } = row.question
    const existing = groups.get(set.id) ?? {
      id: set.id, label: 'Set ' + (groups.size + 1), name: set.title,
      seconds: null, timed: 0, total: 0, question: row.question.id,
    }
    if (!set.passage.length) existing.label = 'Q' + (row.index + 1)
    existing.total++
    if (Number.isFinite(row.seconds)) {
      existing.seconds = (existing.seconds ?? 0) + row.seconds
      existing.timed++
    }
    groups.set(set.id, existing)
  }
  return [...groups.values()]
}

function weekOf(day) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return date.toISOString().slice(0, 10)
}

export function masteryGrid(sessions) {
  const weeks = [...new Set(sessions.map(({ day }) => weekOf(day)))].slice(-8)
  const columns = new Map()
  for (const { day, rows } of sessions) {
    const week = weekOf(day)
    if (!weeks.includes(week)) continue
    for (const row of rows) {
      if (!columns.has(row.category)) columns.set(row.category, new Map())
      const cells = columns.get(row.category)
      const cell = cells.get(week) ?? { correct: 0, answered: 0, refs: new Set() }
      cell.refs.add(row.ref)
      if (row.outcome !== 'skipped') cell.answered++
      if (row.outcome === 'correct') cell.correct++
      cells.set(week, cell)
    }
  }
  return { weeks, categories: [...columns].sort(([a], [b]) => a.localeCompare(b)) }
}
