import { useMemo, useState } from 'react'
import { allCategories, buildRevisionQueue, revisionBuckets, revisionIds } from './revisionData'
import { mistakeReasons } from './diagnostics'
import { clock, outcomes } from './reviewData'
import { sections } from './questionBank'
import ReasonBank from './ReasonBank'

export default function RevisionQueue({ store, preset, onBuild }) {
  const focus = preset ?? {}
  const [section, setSection] = useState('')
  const [bucket, setBucket] = useState(focus.reason || focus.category || focus.session || focus.refs ? 'history' : '')
  const [category, setCategory] = useState(focus.category ?? '')
  const [reason, setReason] = useState(focus.reason ?? '')
  const [limit, setLimit] = useState(focus.session || focus.refs ? 'all' : '10')
  const queue = useMemo(() => buildRevisionQueue(store.exams, store.reviews), [store.exams, store.reviews])
  const sourceSession = focus.session && store.exams.find(({ sessionId }) => sessionId === focus.session)
  const sourceRefs = sourceSession ? new Set(revisionIds(sourceSession.ids)) : focus.refs ? new Set(focus.refs) : null
  const eligible = queue.filter((item) =>
    (!sourceRefs || sourceRefs.has(item.ref)) &&
    (!section || (item.question.set.section ?? 'DM') === section) &&
    (!category || item.category === category) &&
    (!reason || item.reasons.has(reason)) &&
    (bucket === 'history' || (bucket ? item.buckets.includes(bucket) : item.buckets.length > 0)))
  const selected = limit === 'all' ? eligible : eligible.slice(0, Number(limit))
  const ids = revisionIds(selected.map(({ ref }) => ref))
  const label = sourceSession ? 'Session revision' : focus.label || (
    reason ? mistakeReasons[reason] : category || revisionBuckets[bucket] || 'Targeted revision')
  return <section className="xam-panel xam-revision-queue" aria-label="Revision queue">
    <div className="xam-heading">
      <div><h2>Revision Queue</h2><p>{sourceRefs ? 'Questions from the selected analysis.' : 'Choose which questions to practise from your history.'}</p></div>
    </div>
    <div className="xam-history-filters">
      <label>Section <select value={section} onChange={(event) => setSection(event.target.value)}>
        <option value="">All sections</option>
        {Object.entries(sections).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Revision priority <select value={bucket} onChange={(event) => setBucket(event.target.value)}>
        <option value="">All priority questions</option>
        {Object.entries(revisionBuckets).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        <option value="history">All from history</option>
      </select></label>
      <label>Question type <select value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="">All types</option>
        {allCategories(queue).map((name) => <option key={name}>{name}</option>)}
      </select></label>
      <label>Mistake reason <select value={reason} onChange={(event) => setReason(event.target.value)}>
        <option value="">All reasons</option>
        {Object.entries(mistakeReasons).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Questions to practise <select value={limit} onChange={(event) => setLimit(event.target.value)}>
        <option value="5">Up to 5</option><option value="10">Up to 10</option><option value="20">Up to 20</option><option value="all">All matches</option>
      </select></label>
      <button type="button" disabled={!ids.length} onClick={() => onBuild({ ids, label })}>Build revision test</button>
    </div>
    <p role="status">{eligible.length} matching · {ids.length} selected</p>
    {selected.length ? <ul className="xam-days">
      {selected.map(({ question, ref, category: type, buckets, latest, reasons }) => <li key={ref}>
        <div>
          <strong>{question.set.year} · {sections[question.set.section ?? 'DM']} · Q{question.number} · {question.set.title}</strong>
          <p>{type} · Latest: {outcomes[latest.outcome]}{Number.isFinite(latest.seconds) ? ' in ' + clock(latest.seconds) : ''}</p>
          <p>{[...buckets.map((id) => revisionBuckets[id]), ...[...reasons].map((id) => mistakeReasons[id])].join(' · ')}</p>
        </div>
      </li>)}
    </ul> : <p className="xam-empty">{queue.length ? 'No questions match these filters.' : 'Complete a practice session to build your revision queue.'}</p>}
    <ReasonBank store={store} onBuild={onBuild} />
    <details>
      <summary>How revision priority works</summary>
      <p>Repeated errors come first. Later attempts update each question’s status. Retention checks become due after seven days for questions you corrected after a miss. Correct answers in two separate test sessions or blind reattempts at least seven days apart can clear that retention flag.</p>
    </details>
  </section>
}
