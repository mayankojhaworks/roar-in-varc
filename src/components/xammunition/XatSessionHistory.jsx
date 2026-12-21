import { useMemo, useState } from 'react'
import { indiaDate, formatDay } from './practice'
import { questionList, sections } from './questionBank'
import { clock } from './reviewData'

const types = {
  'full-paper': 'Full paper', custom: 'Custom practice', 'single-set': 'Single set',
  'single-question': 'Single question', revision: 'Revision practice', unknown: 'Type unavailable',
}
const initial = { query: '', section: '', year: '', category: '', type: '', from: '', to: '', review: '' }

function summarize(session, reviews) {
  const questions = questionList(session.ids)
  const review = Object.values(reviews?.[session.sessionId] ?? {})
  const sections = [...new Set(questions.map(({ set }) => set.section ?? 'DM'))]
  const years = [...new Set(questions.map(({ set }) => set.year))].sort((a, b) => b - a)
  const categories = [...new Set(questions.map(({ set }) => set.category).filter(Boolean))].sort()
  const day = indiaDate(Date.parse(session.completedAt))
  const type = session.type ?? 'unknown'
  const total = session.correct + session.wrong + session.skipped
  const attempted = session.correct + session.wrong
  const reviewed = review.filter((item) => item.firstRevealedAt).length
  const reattempted = review.filter((item) => item.reattempts?.length).length
  const revision = review.some((item) => item.reattempts?.some(({ type }) => type === 'revision'))
  return {
    session, sections, years, categories, day, type, total, attempted, reviewed, reattempted, revision,
    terms: [session.label, types[type], day, ...years, ...categories, ...questions.map(({ set }) => set.title)].join(' ').toLowerCase(),
  }
}

export default function XatSessionHistory({ exams, reviews, positions, onReview, onRevision }) {
  const [filters, setFilters] = useState(initial)
  const all = useMemo(() => exams.map((session) => summarize(session, reviews)), [exams, reviews])
  const years = [...new Set(all.flatMap((item) => item.years))].sort((a, b) => b - a)
  const categories = [...new Set(all.flatMap((item) => item.categories))].sort()
  const query = filters.query.trim().toLowerCase()
  const matches = all.filter((item) => (
    (!query || query.split(/\s+/).every((term) => item.terms.includes(term))) &&
    (!filters.section || item.sections.includes(filters.section)) &&
    (!filters.year || item.years.includes(Number(filters.year))) &&
    (!filters.category || item.categories.includes(filters.category)) &&
    (!filters.type || item.type === filters.type) &&
    (!filters.from || item.day >= filters.from) && (!filters.to || item.day <= filters.to) &&
    (!filters.review || (filters.review === 'revision' ? item.revision :
      filters.review === 'reattempted' ? item.reattempted : item.reviewed === 0 && item.reattempted === 0))
  ))

  function change(field, event) {
    setFilters((previous) => ({ ...previous, [field]: event.target.value }))
  }

  if (!exams.length) return <p className="xam-empty">Complete an XAT session to start your history.</p>

  return <>
    <div className="xam-history-filters" role="group" aria-label="Filter XAT history">
      <label>Search sessions <input type="search" value={filters.query} onChange={(event) => change('query', event)} /></label>
      <label>Section <select value={filters.section} onChange={(event) => change('section', event)}>
        <option value="">All sections</option>
        {Object.entries(sections).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <label>Paper year <select value={filters.year} onChange={(event) => change('year', event)}>
        <option value="">All years</option>
        {years.map((year) => <option key={year}>{year}</option>)}
      </select></label>
      <label>Question type <select value={filters.category} onChange={(event) => change('category', event)}>
        <option value="">All types</option>
        {categories.map((category) => <option key={category}>{category}</option>)}
      </select></label>
      <label>Session type <select value={filters.type} onChange={(event) => change('type', event)}>
        <option value="">All sessions</option>
        {Object.entries(types).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <label>Review activity <select value={filters.review} onChange={(event) => change('review', event)}>
        <option value="">Any activity</option>
        <option value="unreviewed">Review not started</option>
        <option value="reattempted">Has reattempts</option>
        <option value="revision">Has revision reattempts</option>
      </select></label>
      <label>From <input type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => change('from', event)} /></label>
      <label>To <input type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => change('to', event)} /></label>
      <button type="button" disabled={!Object.values(filters).some(Boolean)} onClick={() => setFilters(initial)}>Clear filters</button>
    </div>
    <p className="xam-meta" role="status">{matches.length} of {all.length} XAT sessions</p>
    {matches.length ? <ul className="xam-days xam-history-sessions">
      {matches.map(({ session, years, type, day, total, attempted, reviewed, reattempted }) => (
        <li key={session.sessionId}>
          <div>
            <strong>{session.label ?? 'Decision Making'} · <time dateTime={day}>{formatDay(day)}</time></strong>
            <p>{types[type]} · {session.attemptMode === 'practice' ? 'Practice Mode' : 'Mock Mode'}{years.length ? ' · ' + years.join(', ') : ''}</p>
            <p>{session.score} / {total} marks · {attempted ? Math.round(session.correct / attempted * 100) + '% accuracy' : 'Accuracy —'} · {total ? Math.round(attempted / total * 100) + '% attempted' : 'Attempts —'} · {clock(session.elapsed)}</p>
            <p>{reviewed}/{total} reviewed · {reattempted} reattempted</p>
          </div>
          <div className="xam-history-actions"><button type="button" onClick={() => onReview(session)}>
            {positions?.[session.sessionId] || reviewed || reattempted ? 'Resume review' : 'Review session'}
          </button>
          <button type="button" onClick={() => onRevision({ session: session.sessionId })}>Revise session</button></div>
        </li>
      ))}
    </ul> : <p className="xam-empty">No XAT sessions match these filters.</p>}
  </>
}
