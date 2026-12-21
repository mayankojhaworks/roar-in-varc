import { CAT_2027_PLAN_START_DATE, CAT_2027_TARGET_DATE } from './constants.js'

const MS_PER_DAY = 24 * 60 * 60 * 1000
const indiaDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function getIndiaDateKey(now = new Date()) {
  const parts = Object.fromEntries(indiaDateFormatter.formatToParts(now).map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function getCalendarDaysBetween(startDate, endDate) {
  return (Date.parse(endDate) - Date.parse(startDate)) / MS_PER_DAY
}

export function buildMissionCalendar(missions, articleBank = []) {
  const firstDay = Date.parse(CAT_2027_PLAN_START_DATE)
  const dayCount = getCalendarDaysBetween(CAT_2027_PLAN_START_DATE, CAT_2027_TARGET_DATE) + 1

  return Array.from({ length: dayCount }, (_, index) => {
    // Replay the published practice sets when the new calendar outlasts the content bank.
    const mission = missions[index % missions.length]
    const date = new Date(firstDay + index * MS_PER_DAY).toISOString().slice(0, 10)

    return {
      ...mission,
      articles: articleBank.length >= 4
        ? Array.from({ length: 4 }, (_, slot) => articleBank[(index * 4 + slot) % articleBank.length])
        : mission.articles,
      contentDayNumber: mission.dayNumber,
      dayNumber: index + 1,
      date: `${date}T00:00:00`,
    }
  })
}
