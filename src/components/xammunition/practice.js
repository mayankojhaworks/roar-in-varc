import { trackingValue } from '../../utils/tracking.js'

const DAY = 86_400_000
const INDIA_OFFSET = 330 * 60_000
export const PRACTICE_LAUNCH = '2026-12-07'
const ROTATION_START = Date.parse(PRACTICE_LAUNCH) / DAY
export const DAILY_CR_COUNT = 10
export const DAILY_RC_COUNT = 8
export const EXAM_DAY = '2027-01-03'
export const OUTCOMES = ['Correct', 'Wrong', 'Skipped']

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

export function indiaDate(now = Date.now()) {
  return new Date(now + INDIA_OFFSET).toISOString().slice(0, 10)
}

export function formatDay(day) {
  return dateFormat.format(new Date(day))
}

export function examCountdown(today) {
  const days = (Date.parse(EXAM_DAY) - Date.parse(today)) / DAY
  if (days < 0) return 'Exam concluded'
  if (days === 0) return 'Exam day'
  return days + (days === 1 ? ' day to go' : ' days to go')
}

export function parseCrLinks(source) {
  const topics = new Map()
  for (const line of source.split(/\r?\n/)) {
    const url = line.trim()
    const match = url.match(/^https:\/\/(?:www\.)?gmatclub\.com\/forum\/(?:(.+)-|topic)(\d+)\.html$/)
    if (!match) continue
    const [, slug, id] = match
    if (topics.has(id)) continue
    const words = slug?.replace(/-+/g, ' ')
    const title = words ? words.charAt(0).toUpperCase() + words.slice(1) : 'GMAT Club question ' + id
    topics.set(id, { id, title, url })
  }
  return [...topics.values()]
}

export function dailyQuestions(pool, day, count = DAILY_CR_COUNT) {
  const offset = (Date.parse(day) / DAY - ROTATION_START) * count
  return Array.from({ length: Math.min(count, pool.length) }, (_, index) => {
    const position = ((offset + index) % pool.length + pool.length) % pool.length
    return pool[position]
  })
}

// The original launch pools and rotation order are versioned and must not
// be reordered: a new pool requires a new effective-date rotation.
export function availablePracticeDay(day, today) {
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
    && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day
    && day >= PRACTICE_LAUNCH && day <= today
}

export function previousPracticeDays(today) {
  if (!availablePracticeDay(today, today)) return []
  const days = []
  for (let time = Date.parse(today) - DAY; time >= Date.parse(PRACTICE_LAUNCH); time -= DAY) {
    days.push(new Date(time).toISOString().slice(0, 10))
  }
  return days
}

export function practiceStatus(marked, total) {
  return marked === 0 ? 'Not attempted' : marked >= total ? 'Completed' : 'In progress'
}

export function gmatPracticeTotals(crRecords, rcRecords) {
  const cr = Object.values(crRecords).map(scoreDay)
  const rc = Object.values(rcRecords).map(rcScore)
  const correct = cr.reduce((sum, day) => sum + day.correct, 0)
  const wrong = cr.reduce((sum, day) => sum + day.wrong, 0)
  const skipped = cr.reduce((sum, day) => sum + day.skipped, 0)
  const passages = rc.reduce((sum, day) => sum + day.count, 0)
  const rcSum = rc.reduce((sum, day) => sum + day.sum, 0)
  return { correct, wrong, skipped, passages,
    crAccuracy: correct + wrong ? Math.round(correct / (correct + wrong) * 100) + '%' : '—',
    rcAccuracy: passages ? Math.round(rcSum / passages) + '%' : '—' }
}

export function scoreDay(responses) {
  const values = Object.values(responses).map(trackingValue)
  const correct = values.filter((value) => value === 'Correct').length
  const wrong = values.filter((value) => value === 'Wrong').length
  const skipped = values.filter((value) => value === 'Skipped').length
  const attempted = correct + wrong
  return {
    correct, wrong, skipped,
    marked: attempted + skipped,
    accuracy: attempted ? Math.round(correct / attempted * 100) + '%' : '—',
  }
}

export function rcPercent(result) {
  const value = trackingValue(result)
  return typeof value === 'number' ? value : value.correct / value.total * 100
}

export function rcScore(records) {
  const passages = Object.values(records).filter((record) => trackingValue(record) != null)
  const sum = passages.reduce((total, result) => total + rcPercent(result), 0)
  return { count: passages.length, sum, accuracy: passages.length ? Math.round(sum / passages.length) + '%' : '—' }
}
