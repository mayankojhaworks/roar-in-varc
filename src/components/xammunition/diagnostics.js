import { originalAnswer, outcomeFor } from './reviewData'

// Primary caselet themes. Some caselets also involve secondary skills.
const dmThemes = [
  'Ethics and fairness', 'People and organisation', 'Stakeholder conflict',
  'Business decisions', 'Policy and governance', 'Quantitative decisions',
]
const dmByYear = {
  2018: [0, 1, 4, 3, 5, 2, 0, 2],
  2019: [1, 0, 4, 3, 3, 3, 3],
  2020: [0, 3, 4, 1, 2, 0, 3],
  2021: [1, 1, 2, 2, 3, 2, 0],
  2022: [4, 1, 1, 2, 3, 4, 0],
  2023: [1, 2, 5, 0, 0, 1, 3, 0],
  2024: [0, 1, 1, 3, 3, 4, 0],
  2025: [3, 0, 0, 1, 3, 3, 3],
  2026: [1, 3, 1, 3, 0, 2, 1],
}

export const mistakeReasons = {
  stem: 'Misread the question',
  context: 'Misread the passage or caselet',
  elimination: 'Eliminated a viable option',
  close: 'Chose poorly between two close options',
  concept: 'Concept gap',
  timing: 'Time pressure',
  carelessness: 'Careless error',
  selection: 'Poor question selection',
}

export const efficiencyLabels = {
  fastCorrect: 'Within target · correct',
  slowCorrect: 'Over target · correct',
  fastWrong: 'Within target · wrong',
  slowWrong: 'Over target · wrong',
}

export function questionCategory(question) {
  const { set } = question
  if (set.section === 'VALR') return set.category ?? 'Other VALR'
  const caselet = Number(set.id.split('-').at(-1))
  return dmThemes[dmByYear[set.year]?.[caselet - 1]] ?? 'Other DM'
}

export function timingTarget(question, includesInitialReading = false) {
  const { set } = question
  const category = questionCategory(question)
  const base = category === 'Quantitative decisions' ? 150 :
    set.section !== 'VALR' || set.passage.length ? 100 :
      /grammar|vocabulary|spelling/i.test(category) ? 60 : 90
  // First visit to a passage or caselet carries a reading allowance.
  return base + (includesInitialReading && set.passage.length ? 75 : 0)
}

export function sessionRows(questions, session) {
  const setsByQuestion = new Map(questions.map((question) => [question.id, question.set.id]))
  const firstReaders = new Map()
  for (const visit of session.visits ?? []) {
    const setId = setsByQuestion.get(visit.questionId)
    if (setId && !firstReaders.has(setId)) firstReaders.set(setId, visit.questionId)
  }
  return questions.map((question, index) => {
    const answer = session.answers?.[question.id] ?? null
    const key = originalAnswer(session, question)
    const seconds = session.times?.[question.id]
    // Older records lack a visit order. A passage's reading time cannot be allocated reliably.
    const reliableTarget = !question.set.passage.length || firstReaders.has(question.set.id)
    const target = reliableTarget ? timingTarget(question, firstReaders.get(question.set.id) === question.id) : null
    return { question, index, answer, key, outcome: outcomeFor(answer, key), seconds, target,
      ref: question.set.id + '#' + question.number, category: questionCategory(question) }
  })
}

function pointValue(session, outcome) {
  return session.marking?.[outcome] ?? ({ correct: 1, wrong: -.25, skipped: 0 })[outcome]
}

export function diagnoseSession(rows, session, reviews = {}) {
  const groups = Object.fromEntries(Object.keys(efficiencyLabels).map((key) => [key, []]))
  const categories = new Map()
  const changes = new Map()
  let recovered = 0
  let recoveryCovered = 0
  let recoveryEligible = 0
  let unstable = 0

  for (const row of rows) {
    const { question, seconds, target, outcome, category } = row
    const typed = categories.get(category) ?? { rows: [], correct: 0, wrong: 0, skipped: 0, net: 0, time: 0, timed: 0 }
    typed.rows.push(row)
    typed[outcome]++
    typed.net += pointValue(session, outcome)
    if (Number.isFinite(seconds)) {
      typed.time += seconds
      typed.timed++
      if (target !== null && outcome !== 'skipped') {
        const key = (seconds > target ? 'slow' : 'fast') + (outcome === 'correct' ? 'Correct' : 'Wrong')
        groups[key].push(row)
      }
    }
    categories.set(category, typed)

    if (outcome !== 'correct') recoveryEligible++
    const blind = reviews[question.id]?.reattempts?.find((attempt) => attempt.type === 'blind')
    if (blind && outcome !== 'correct') {
      recoveryCovered++
      if (blind.outcome === 'correct') recovered += pointValue(session, 'correct') - pointValue(session, outcome)
    }
    if (blind && outcome === 'correct' && blind.outcome !== 'correct') unstable++

    const first = session.firstAnswers?.[question.id]
    if (first && first !== row.answer) {
      const before = outcomeFor(first, row.key)
      const name = before + ':' + outcome
      const transition = changes.get(name) ?? { before, after: outcome, rows: [], delta: 0 }
      transition.rows.push(row)
      transition.delta += pointValue(session, outcome) - pointValue(session, before)
      changes.set(name, transition)
    }
  }

  return { groups, categories, changes, recovered, recoveryCovered, recoveryEligible, unstable }
}
