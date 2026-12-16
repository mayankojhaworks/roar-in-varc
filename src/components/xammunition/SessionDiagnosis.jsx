import { useMemo } from 'react'
import { diagnoseSession, efficiencyLabels, mistakeReasons, sessionRows } from './diagnostics'
import { clock, outcomes } from './reviewData'
import { categoryProgress } from './revisionData'

function signed(value) {
  return (value > 0 ? '+' : '') + value.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
}

function QuestionLinks({ rows, onQuestion, label, showTarget = false }) {
  return <div className="xam-review-controls">
    {rows.map((row) => <button key={row.question.id} type="button" onClick={() => onQuestion(row.question.id)}
      aria-label={label + ' · Question ' + (row.index + 1)}>
      Q{row.index + 1}{Number.isFinite(row.seconds) ? ' · ' + clock(row.seconds) : ''}{showTarget && row.target !== null ? ' / ' + clock(row.target) : ''}
    </button>)}
  </div>
}

function MistakeSummary({ reviews, onRevision }) {
  const counts = {}
  for (const questions of Object.values(reviews ?? {})) {
    for (const item of Object.values(questions)) {
      for (const reason of item.mistakes ?? []) counts[reason] = (counts[reason] ?? 0) + 1
    }
  }
  const ranking = Object.entries(counts).sort((a, b) => b[1] - a[1])
  return <details>
    <summary>Recurring mistakes</summary>
    {ranking.length ? <ul className="xam-days">
      {ranking.map(([reason, count]) => <li key={reason}>
        <span>{mistakeReasons[reason]} · {count} recorded {count === 1 ? 'instance' : 'instances'}</span>
        <button type="button" onClick={() => onRevision({ reason })}>Practise this mistake</button>
      </li>)}
    </ul> : <p>Tag a reason under any wrong or skipped question to start tracking recurring mistakes.</p>}
  </details>
}

export default function SessionDiagnosis({ questions, session, store, onQuestion, onRevision }) {
  const data = useMemo(() => {
    const rows = sessionRows(questions, session)
    return { rows, ...diagnoseSession(rows, session, store.reviews?.[session.sessionId]) }
  }, [questions, session, store.reviews])
  const historical = useMemo(() => categoryProgress(store.exams), [store.exams])
  const timedSkips = data.rows.filter((row) => row.outcome === 'skipped' && row.seconds > 0)
  const rowById = new Map(data.rows.map((row) => [row.question.id, row]))
  const visits = (session.visits ?? []).filter((visit) => rowById.has(visit.questionId))
  const changed = [...data.changes.values()]
  const gain = changed.reduce((sum, item) => sum + item.delta, 0)

  return <section className="xam-diagnosis" aria-label="Performance diagnosis">
    <div className="xam-heading">
      <h3>Performance diagnosis</h3>
      <button type="button" onClick={() => onRevision({ session: session.sessionId })}>Revise this session</button>
    </div>

    <details>
      <summary>Time and accuracy</summary>
      <p>Each button shows time spent / practice target. Targets vary by question type. The first recorded visit to a passage or caselet gets a 75-second reading allowance.</p>
      <div className="xam-diagnosis-grid">
        {Object.entries(efficiencyLabels).map(([id, label]) => <div key={id} className="xam-diagnosis-card">
          <strong>{label} · {data.groups[id].length}</strong>
          <QuestionLinks rows={data.groups[id]} onQuestion={onQuestion} label={label} showTarget />
          {id !== 'fastCorrect' && data.groups[id].length > 0 && <button type="button"
            onClick={() => onRevision({ refs: data.groups[id].map(({ ref }) => ref), label })}>Revise these questions</button>}
        </div>)}
      </div>
      {timedSkips.length > 0 && <div>
        <p>Time spent on skipped questions: {clock(timedSkips.reduce((sum, row) => sum + row.seconds, 0))}</p>
        <QuestionLinks rows={timedSkips} onQuestion={onQuestion} label="Timed skip" />
      </div>}
      <p>Skipped questions and questions without a reliable timing target stay outside these groups.</p>
    </details>

    <details>
      <summary>Performance by question type</summary>
      <p>DM types describe the primary theme of each caselet. Accuracy uses answered questions.</p>
      <div className="xam-review-table" tabIndex={0} role="region" aria-label="Question-type performance">
        <table>
          <thead><tr><th scope="col">Type</th><th scope="col">Correct / Wrong / Skipped</th><th scope="col">Accuracy</th><th scope="col">Net marks</th><th scope="col">Average time</th><th scope="col">Practice</th></tr></thead>
          <tbody>{[...data.categories].map(([category, item]) => {
            const attempts = item.correct + item.wrong
            return <tr key={category}>
              <th scope="row">{category}</th><td>{item.correct} / {item.wrong} / {item.skipped}</td>
              <td>{attempts ? Math.round(item.correct / attempts * 100) + '% · ' + attempts + ' answered' : '—'}</td>
              <td>{signed(item.net)}</td><td>{item.timed ? clock(item.time / item.timed) + ' · ' + item.timed + ' timed' : 'Not recorded'}</td>
              <td><button type="button" onClick={() => onRevision({ category })}>Practise type</button></td>
            </tr>
          })}</tbody>
        </table>
      </div>
      {[...data.categories.keys()].map((category) => <TypeProgress key={category} category={category} stats={historical.get(category)} />)}
    </details>

    <details>
      <summary>Recoverable marks{data.recoveryCovered ? ' · ' + signed(data.recovered) : ''}</summary>
      <p>{data.recoveryCovered} of {data.recoveryEligible} originally wrong or skipped questions reattempted blind.</p>
      {data.recoveryCovered > 0 && <p>Original score: {session.score}. Including recovered marks: {session.score + data.recovered}.</p>}
      {data.unstable > 0 && <p>{data.unstable} originally correct {data.unstable === 1 ? 'question was' : 'questions were'} missed on the first blind reattempt.</p>}
      <p>Only the first blind reattempt per question counts. Your submitted score stays fixed.</p>
    </details>

    <MistakeSummary reviews={store.reviews} onRevision={onRevision} />

    <details>
      <summary>Visit timeline</summary>
      {visits.length ? <>
        {session.telemetry !== 'complete' && <p>Only visits captured after recording began are available.</p>}
        <ol className="xam-visit-list">
          {visits.map((visit, i) => {
            const row = rowById.get(visit.questionId)
            const start = clock(visit.elapsedAtEntry), duration = clock(visit.seconds)
            return <li key={i}><button type="button" onClick={() => onQuestion(visit.questionId)}>
              Q{row.index + 1} · {duration}
            </button><span>at {start}</span></li>
          })}
        </ol>
      </> : <p>No visit timeline was recorded for this session.</p>}
    </details>

    <details>
      <summary>Answer changes{changed.length ? ' · ' + signed(gain) + ' marks' : ''}</summary>
      {changed.length ? changed.map(({ before, after, rows, delta }) => <div key={before + after}>
        <p>{outcomes[before]} → {outcomes[after]} · {rows.length} · {signed(delta)} marks</p>
        <QuestionLinks rows={rows} onQuestion={onQuestion} label={outcomes[before] + ' to ' + outcomes[after]} />
      </div>) : <p>{session.telemetry === 'complete' ? 'No first-to-final answer changes.' : 'No first-to-final changes can be established from the available record.'}</p>}
      {session.telemetry === 'partial' && <p>Some earlier answer changes were unavailable.</p>}
    </details>
  </section>
}

function TypeProgress({ category, stats }) {
  if (!stats) return null
  const ratio = ({ correct, attempted }) => attempted ? correct + '/' + attempted : '—'
  return <p>{category} · first attempts {ratio(stats.first)} correct · repeats {ratio(stats.repeats)} correct
    {stats.samples.length > 1 && ' · recent sessions: ' + stats.samples.map(ratio).join(' → ') + ' correct (oldest first)'}</p>
}
