import { useMemo, useState } from 'react'
import { questionList, sections } from './questionBank'
import { clock } from './reviewData'

export function reasonRecords(store) {
  return Array.isArray(store.reasons) ? store.reasons : []
}

export function wasResolved(entry, store) {
  const correct = (run) => run?.answers?.[entry.questionId] && run.answers[entry.questionId] === run.questions?.[entry.questionId]?.answer
  return store.exams.some(run => correct(run) && (run.checked?.[entry.questionId] > entry.at || Date.parse(run.completedAt) > entry.at && run.sessionId !== entry.sessionId))
    || Boolean(correct(store.draft) && store.draft.checked?.[entry.questionId] > entry.at)
    || Object.values(store.reviews ?? {}).some(review => review[entry.questionId]?.reattempts?.some(attempt => attempt.outcome === 'correct' && Date.parse(attempt.at) > entry.at))
}

function ReasonEntry({ entry, store }) {
  return <div className="xam-reason-entry">
    <strong>{entry.action === 'flag' ? 'Marked for review' : 'Skipped'} · {new Date(entry.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} · {clock(entry.seconds)}</strong>
    <p>{entry.text}</p><small>{wasResolved(entry, store) ? 'Correct later' : 'Awaiting a later correct answer'}</small>
  </div>
}

export function AttemptReasons({ store, questionId, sessionId, hidden = false }) {
  const all = reasonRecords(store).filter(entry => entry.questionId === questionId)
  const current = all.filter(entry => entry.sessionId === sessionId)
  const previous = all.filter(entry => entry.sessionId !== sessionId)
  return <>
    {!hidden && current.length > 0 && <section className="xam-attempt-reasons"><h3>Reasons recorded during this attempt</h3>{current.map(entry => <ReasonEntry key={entry.id} entry={entry} store={store} />)}</section>}
    {previous.length > 0 && <details key={questionId} className="xam-attempt-reasons"><summary>View previous reasons ({previous.length})</summary>{previous.slice().reverse().map(entry => <ReasonEntry key={entry.id} entry={entry} store={store} />)}</details>}
  </>
}

export default function ReasonBank({ store, onBuild }) {
  const [filters, setFilters] = useState({ search: '', section: '', year: '', category: '', action: '', status: '', from: '', to: '' })
  const change = (key, value) => setFilters(previous => ({ ...previous, [key]: value }))
  const entries = useMemo(() => reasonRecords(store).map(entry => ({ entry, question: questionList([entry.ref])[0] })).filter(row => row.question), [store])
  const matches = entries.filter(({ entry, question }) => {
    const day = new Date(entry.at + 19800000).toISOString().slice(0, 10)
    return (!filters.search || entry.text.toLowerCase().includes(filters.search.toLowerCase()))
      && (!filters.section || (question.set.section ?? 'DM') === filters.section)
      && (!filters.year || String(question.set.year) === filters.year)
      && (!filters.category || question.set.category === filters.category)
      && (!filters.action || entry.action === filters.action)
      && (!filters.status || (filters.status === 'resolved') === wasResolved(entry, store))
      && (!filters.from || day >= filters.from) && (!filters.to || day <= filters.to)
  }).sort((a, b) => b.entry.at - a.entry.at)
  const ids = [...new Set(matches.map(({ entry }) => entry.ref))]
  const select = (key, label, options) => <label>{label}<select value={filters[key]} onChange={e => change(key, e.target.value)}><option value="">All</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
  return <section className="xam-attempt-reasons">
    <h3>Reason Bank</h3><p>Reasons from your own XAT Practice Mode attempts.</p>
    <div className="xam-history-filters">
      <label>Search reasons<input type="search" value={filters.search} onChange={e => change('search', e.target.value)} /></label>
      {select('section', 'Section', Object.entries(sections))}
      {select('year', 'Year', [...new Set(entries.map(({ question }) => question.set.year))].sort((a,b)=>b-a).map(year => [year,year]))}
      {select('category', 'Question type', [...new Set(entries.map(({ question }) => question.set.category).filter(Boolean))].sort().map(value => [value,value]))}
      {select('action', 'Action', [['skip','Skipped'],['flag','Marked for review']])}
      {select('status', 'Status', [['pending','Awaiting correct answer'],['resolved','Correct later']])}
      <label>From<input type="date" value={filters.from} onChange={e => change('from',e.target.value)} /></label><label>To<input type="date" value={filters.to} onChange={e => change('to',e.target.value)} /></label>
    </div>
    <p role="status">{matches.length} reasons · {ids.length} questions</p>
    <button type="button" disabled={!ids.length} onClick={() => onBuild({ ids, label: 'Reason Bank revision', attemptMode: 'practice' })}>Practise matching questions</button>
    {matches.map(({ entry, question }) => <article key={entry.id} className="xam-reason-entry">
      <strong>XAT {question.set.year} · {sections[question.set.section ?? 'DM']} · Q{question.number} · {question.set.category}</strong>
      <ReasonEntry entry={entry} store={store} />
      <button type="button" onClick={() => onBuild({ ids: [entry.ref], label: 'Reason Bank revision', attemptMode: 'practice' })}>Practise this question</button>
    </article>)}
    {!matches.length && <p className="xam-empty">No matching reasons.</p>}
  </section>
}
