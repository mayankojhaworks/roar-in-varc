import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { AttemptReasons } from './ReasonBank'
import SessionDiagnosis from './SessionDiagnosis'
import { mistakeReasons } from './diagnostics'
import { estimateSectionPercentile } from './benchmarks'
import PercentileMetric from './PercentileMetric'
import { papers } from './questionBank'
import { fullPaperIdentity } from './fullPaper'
import { openSessionPdf, sessionPdfRows } from './sessionPdf'
import { buildAttemptIndex, clock, firstReveal, originalAnswer, outcomeFor, outcomes } from './reviewData'

const letters = 'ABCDE'
const PostTestCharts = lazy(() => import('./PostTestCharts'))
const attemptLabels = { blind: 'Blind reattempt', revision: 'Revision reattempt' }
const dateTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
})
const filters = {
  all: 'All questions', correct: 'Correct', wrong: 'Wrong', skipped: 'Skipped',
  flagged: 'Marked for review', reattempted: 'Reattempted', unreviewed: 'Unreviewed',
}
const blindFilters = ['all', 'reattempted', 'unreviewed']

function matchesFilter(question, filter) {
  if (filter === 'all') return true
  if (filter === 'flagged') return question.flagged
  if (filter === 'reattempted') return question.reattempted
  if (filter === 'unreviewed') return !question.reviewed
  return question.outcome === filter
}

function writeQuestionReview(data, sessionId, questionId, change) {
  const session = data.reviews?.[sessionId] ?? {}
  const previous = session[questionId] ?? {}
  const next = change(previous)
  if (next === previous) return data
  return {
    ...data,
    reviews: { ...data.reviews, [sessionId]: { ...session, [questionId]: next } },
  }
}

function QuestionHistory({ attempts }) {
  const totals = Object.fromEntries(Object.keys(outcomes).map((outcome) => [
    outcome, attempts.filter((attempt) => attempt.outcome === outcome).length,
  ]))
  return <div className="xam-review-detail">
    <p>{attempts.length} recorded · {totals.correct} correct · {totals.wrong} wrong · {totals.skipped} skipped</p>
    <div className="xam-review-table" tabIndex={0} role="region" aria-label="Question attempt history">
      <table>
        <thead><tr><th scope="col">Date (IST)</th><th scope="col">Attempt</th><th scope="col">Answer</th><th scope="col">Outcome</th><th scope="col">Time</th></tr></thead>
        <tbody>{attempts.slice().reverse().map((attempt) => (
          <tr key={attempt.id}>
            <td><time dateTime={attempt.at}>{dateTime.format(new Date(attempt.at))}</time></td>
            <td>{attemptLabels[attempt.type] ?? attempt.label}</td>
            <td>{attempt.answer ?? '—'}</td>
            <td><span className="xam-review-outcome" data-outcome={attempt.outcome}>{outcomes[attempt.outcome]}</span></td>
            <td>{clock(attempt.seconds)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  </div>
}

function ReattemptTimer({ started }) {
  const [now, setNow] = useState(started)
  useEffect(() => {
    const id = window.setInterval(() => setNow(performance.now()), 250)
    return () => window.clearInterval(id)
  }, [])
  return <span>{clock((now - started) / 1000)} elapsed</span>
}

export default function ReviewWorkspace({ session, questions, label, onBack, store, update, renderContent, onRevision, initialQuestionId, initialAnalysis = false }) {
  const sessionId = session.sessionId
  const [selected, setSelected] = useState(() => initialQuestionId ?? store.reviewPositions?.[sessionId] ?? questions[0]?.id)
  const [mode, setMode] = useState(initialAnalysis ? 'reveal' : 'blind')
  const [filter, setFilter] = useState('all')
  const [retry, setRetry] = useState(null)
  const [notice, setNotice] = useState('')
  const [showCharts, setShowCharts] = useState(false)
  const [pdfOpen, setPdfOpen] = useState(false)
  const [pdfNotice, setPdfNotice] = useState('')
  const questionFocus = useRef(null)
  const analysisFocus = useRef(null)
  const chartsFocus = useRef(null)
  const reveal = mode === 'reveal'
  useEffect(() => {
    if (initialAnalysis) {
      analysisFocus.current?.focus({ preventScroll: true })
      analysisFocus.current?.scrollIntoView({ block: 'start' })
    }
  }, [initialAnalysis])
  const review = store.reviews?.[sessionId] ?? {}
  const hasFlags = session.flags != null
  const questionHistory = useMemo(() => reveal ? buildAttemptIndex(store.exams, store.reviews) : null,
    [reveal, store.exams, store.reviews])
  const totals = session.correct + session.wrong + session.skipped
  const attempted = session.correct + session.wrong
  const pdfRows = pdfOpen ? sessionPdfRows(session, questions) : null
  const fullPaper = fullPaperIdentity(session, questions, papers)
  const percentile = fullPaper && session.attemptMode !== 'practice'
    ? estimateSectionPercentile(fullPaper.year, fullPaper.section, session.score)
    : null
  const available = questions.map((question, index) => ({
    ...question, index, outcome: outcomeFor(session.answers?.[question.id], originalAnswer(session, question)),
    flagged: Boolean(session.flags?.[question.id]),
    reattempted: Boolean(review[question.id]?.reattempts?.length),
    reviewed: Boolean(review[question.id]?.firstRevealedAt),
  }))
  const matching = available.filter((question) => matchesFilter(question, filter) ||
    (filter === 'unreviewed' && (reveal || retry) && question.id === selected))
  const question = matching.find(({ id }) => id === selected) ?? matching[0]
  const answerOpen = reveal && question?.reviewed
  const position = matching.findIndex(({ id }) => id === question?.id)
  const key = question && originalAnswer(session, question)
  const original = question && session.answers?.[question.id]
  const previousReveal = question && firstReveal(store.reviews, question.id)
  const reattempts = question ? review[question.id]?.reattempts ?? [] : []

  function openQuestion(id, showAnswer) {
    if (!id) return
    setSelected(id)
    setNotice('')
    update((data) => {
      let next = data.reviewPositions?.[sessionId] === id ? data : {
        ...data, reviewPositions: { ...data.reviewPositions, [sessionId]: id },
      }
      if (showAnswer) {
        next = writeQuestionReview(next, sessionId, id, (entry) => entry.firstRevealedAt ? entry : {
          ...entry, firstRevealedAt: new Date().toISOString(),
        })
      }
      return next
    })
  }

  function switchMode(next) {
    if (next === mode) return
    if (next === 'reveal' && question) openQuestion(question.id, true)
    if (next === 'blind' && !blindFilters.includes(filter)) setFilter('all')
    setMode(next)
    setNotice('')
    if (next === 'reveal') requestAnimationFrame(() => {
      analysisFocus.current?.focus({ preventScroll: true })
      analysisFocus.current?.scrollIntoView({ block: 'start' })
    })
  }

  function openCharts() {
    if (!chartsFocus.current) return
    chartsFocus.current.open = true
    chartsFocus.current.querySelector('summary')?.focus({ preventScroll: true })
    chartsFocus.current.scrollIntoView({ block: 'start' })
  }

  function changeFilter(value) {
    setFilter(value)
    const choices = available.filter((item) => matchesFilter(item, value))
    const target = choices.find(({ id }) => id === question?.id) ?? choices[0]
    if (target) openQuestion(target.id, reveal)
    else setSelected(null)
  }

  function navigate(id, resetFilter = false) {
    if (resetFilter) setFilter('all')
    openQuestion(id, reveal)
    requestAnimationFrame(() => questionFocus.current?.focus())
  }

  function saveReattempt(answer, ended) {
    const seconds = Math.max(0, (ended - retry.started) / 1000)
    const at = new Date().toISOString()
    const id = crypto.randomUUID()
    update((data) => writeQuestionReview(data, sessionId, question.id, (entry) => ({
      ...entry,
      reattempts: [...(entry.reattempts ?? []), {
        id, at, seconds, answer,
        type: firstReveal(data.reviews, question.id) ? 'revision' : 'blind',
        outcome: outcomeFor(answer, key),
      }],
    })))
    setRetry(null)
    setNotice('Reattempt recorded.')
  }

  function setMistake(reason, checked) {
    update((data) => writeQuestionReview(data, sessionId, question.id, (entry) => {
      const reasons = new Set(entry.mistakes ?? [])
      if (checked) reasons.add(reason)
      else reasons.delete(reason)
      return { ...entry, mistakes: [...reasons] }
    }))
  }

  return <section className="xam-panel xam-dm-review xam-review-workspace" aria-label="Session review">
    <div className="xam-heading">
      <div><h2>{label} results</h2><p>{session.expired ? 'Time limit reached · ' : ''}{totals} questions · {clock(session.elapsed)} elapsed</p></div>
      <button type="button" disabled={Boolean(retry)} onClick={onBack}>Back</button>
    </div>
    <div className="xam-review-controls" role="group" aria-label="Review mode">
      <button type="button" aria-pressed={!reveal} disabled={Boolean(retry)} onClick={() => switchMode('blind')}>Blind reattempt</button>
      <button type="button" aria-pressed={reveal} disabled={Boolean(retry)} className="xam-view-analysis" onClick={() => switchMode('reveal')}>View Test Analysis</button>
    </div>
    {reveal && <section className="xam-analysis-summary" aria-labelledby="xam-analysis-title">
      <h3 id="xam-analysis-title" ref={analysisFocus} tabIndex={-1}>Test analysis</h3>
      {percentile ? <PercentileMetric year={fullPaper.year} section={fullPaper.section}
        score={session.score} maximum={totals} estimate={percentile} />
        : <p className="xam-meta">Sectional percentile estimates are available for complete single-year mocks.</p>}
      <dl className="xam-metrics xam-review-metrics">
      <div><dt>Original score</dt><dd>{session.score} / {totals}</dd></div>
      <div><dt>Accuracy</dt><dd>{attempted ? Math.round(session.correct / attempted * 100) + '%' : '—'}</dd></div>
      <div><dt>Correct</dt><dd>{session.correct}</dd></div>
      <div><dt>Wrong</dt><dd>{session.wrong}</dd></div>
      <div><dt>Skipped</dt><dd>{session.skipped}</dd></div>
      </dl>
      <div className="xam-review-controls">
        <button type="button" className="xam-view-analysis" aria-expanded={pdfOpen} aria-controls="xam-pdf-options" onClick={() => { setPdfOpen(!pdfOpen); setPdfNotice('') }}>Download Test PDF</button>
        <button type="button" onClick={openCharts}>View session charts</button>
      </div>
      {pdfOpen && <div id="xam-pdf-options" className="xam-pdf-options" role="group" aria-label="PDF export options">
        {!pdfRows ? <p className="xam-meta">PDF unavailable: the original session question list is incomplete.</p> : <>
          {[
            ['paper', 'Question Paper', 'Questions only'],
            ['solutions', 'Question Paper with Solutions', 'Questions, answer key and detailed solutions'],
            ['revision', 'Revision PDF', 'Incorrect, skipped and marked-for-review questions'],
          ].map(([id, title, description]) => <button key={id} type="button"
            disabled={id === 'revision' && !pdfRows.some(row => row.revision)}
            onClick={() => setPdfNotice(openSessionPdf(session, questions, id, label))}>
            <strong>{title}</strong><small>{description}</small>
          </button>)}
          <p className="xam-meta">All PDFs include your original marked answers on the final page. Save from the print preview.</p>
        </>}
        {pdfNotice && <p role="status">{pdfNotice}</p>}
      </div>}
    </section>}
    <div className="xam-review-controls">
      <label>Question filter <select value={filter} disabled={Boolean(retry)} onChange={(event) => changeFilter(event.target.value)}>
        {Object.entries(filters).filter(([id]) => (reveal || blindFilters.includes(id)) && (id !== 'flagged' || hasFlags))
          .map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      {reveal && <p className="xam-review-legend">
        {Object.entries(outcomes).map(([id, name]) => <span key={id} className="xam-review-outcome" data-outcome={id}>{name}</span>)}
        {hasFlags ? <span>⚑ Marked for review</span> : <span>Review flags unavailable for this session</span>}
      </p>}
    </div>
    <nav className="xam-review-tray" aria-label="Review questions">
      {matching.map((item) => <button key={item.id} type="button" disabled={Boolean(retry)}
        aria-current={item.id === question?.id ? 'true' : undefined}
        data-outcome={reveal ? item.outcome : undefined}
        aria-label={['Question ' + (item.index + 1), reveal && outcomes[item.outcome],
          reveal && item.flagged && filters.flagged, item.reattempted && filters.reattempted].filter(Boolean).join(', ')}
        onClick={() => navigate(item.id)}>
        {item.index + 1}{reveal && item.flagged && <span aria-hidden="true">⚑</span>}
      </button>)}
    </nav>
    {question ? <article className="xam-review-question" aria-labelledby="xam-review-question-title">
      <div className="xam-heading">
        <h3 id="xam-review-question-title" ref={questionFocus} tabIndex={-1}>
          Question {question.index + 1}{reveal && ' · XAT ' + question.set.year + ' Q' + question.number}
        </h3>
        {reveal && <span className="xam-review-outcome" data-outcome={question.outcome}>{outcomes[question.outcome]}</span>}
      </div>
      {(answerOpen || retry) && question.set.passage.length > 0 && <details key={question.id} open>
        <summary>{question.set.section === 'VALR' ? 'Passage' : 'Caselet'}</summary>
        {renderContent(question.set.passage, question.set.category === 'Poetry')}
      </details>}
      {(answerOpen || retry) && <div className="xam-dm-review-body">{renderContent(question.body)}</div>}
      {reveal && <AttemptReasons store={store} questionId={question.id} sessionId={sessionId} />}
      {answerOpen ? <>
        <ol type="A" className="xam-dm-review-options">
          {question.options.map((option, i) => (
            <li key={letters[i]} data-review={letters[i] === key ? 'correct' : letters[i] === original ? 'wrong' : undefined}>
              {renderContent(option)}
            </li>
          ))}
        </ol>
        <p className="xam-dm-answer"><strong>Correct answer {key}</strong> · Original answer {original ?? '—'} · Original time {clock(session.times?.[question.id])}</p>
        {reattempts.length > 0 && <p className="xam-meta">
          Latest {attemptLabels[reattempts.at(-1).type].toLowerCase()} · {reattempts.at(-1).answer ?? 'Skipped'} · {outcomes[reattempts.at(-1).outcome]} · {clock(reattempts.at(-1).seconds)}
        </p>}
        <div className="xam-dm-review-body">{renderContent(question.solution)}</div>
        {question.outcome !== 'correct' && <details key={'mistakes-' + question.id}>
          <summary>Tag what went wrong</summary>
          <fieldset className="xam-mistake-options">
            <legend>Reasons for this result</legend>
            {Object.entries(mistakeReasons).map(([id, label]) => <label key={id}>
              <input type="checkbox" checked={Boolean(review[question.id]?.mistakes?.includes(id))}
                onChange={(event) => setMistake(id, event.target.checked)} />{label}
            </label>)}
          </fieldset>
        </details>}
        <details key={'history-' + question.id}>
          <summary>Question history</summary>
          <QuestionHistory attempts={questionHistory.get(question.id) ?? []} />
        </details>
      </> : reveal ? <button type="button" onClick={() => openQuestion(question.id, true)}>Reveal this answer</button> : <>
        {previousReveal && <p className="xam-meta">The solution has been viewed. Your next attempt will be recorded as revision.</p>}
        {retry ? <div className="xam-review-retry">
          <ReattemptTimer started={retry.started} />
          <fieldset>
            <legend>Choose an answer</legend>
            {question.options.map((option, i) => <label key={letters[i]} className="xam-review-option">
              <strong className="xam-option-key">{letters[i]}.</strong>
              <input type="radio" name="xam-retry-answer" checked={retry.answer === letters[i]}
                onChange={() => setRetry({ ...retry, answer: letters[i] })} />
              <span>{option[0]}
                {option.slice(1).map((line, index) => <span className="xam-dm-line" key={index}>{line}</span>)}
              </span>
            </label>)}
          </fieldset>
          <div className="xam-review-controls">
            <button type="button" disabled={!retry.answer} onClick={() => saveReattempt(retry.answer, performance.now())}>Save reattempt</button>
            <button type="button" onClick={() => saveReattempt(null, performance.now())}>Skip question</button>
            <button type="button" onClick={() => setRetry(null)}>Cancel reattempt</button>
          </div>
        </div> : <button type="button" onClick={() => {
          setNotice('')
          setRetry({ started: performance.now(), answer: null })
        }}>Start reattempt</button>}
        {notice && <p role="status">{notice}</p>}
      </>}
      <div className="xam-review-controls xam-review-navigation">
        <button type="button" disabled={Boolean(retry) || position <= 0} onClick={() => navigate(matching[position - 1].id)}>Previous question</button>
        <button type="button" disabled={Boolean(retry) || position + 1 >= matching.length} onClick={() => navigate(matching[position + 1].id)}>Next question</button>
      </div>
    </article> : <p className="xam-empty">{questions.length ? 'No questions match this filter.' : 'The questions in this session are unavailable.'}</p>}
    {reveal && <details ref={chartsFocus} className="xam-session-charts" onToggle={(event) => setShowCharts(event.currentTarget.open)}>
      <summary>Session charts</summary>
      {showCharts && <Suspense fallback={<p role="status">Loading session charts…</p>}>
        <PostTestCharts store={store} session={session} onQuestion={(id) => navigate(id, true)} />
      </Suspense>}
    </details>}
    {reveal && onRevision && <SessionDiagnosis questions={questions} session={session} store={store}
      onQuestion={(id) => navigate(id, true)} onRevision={onRevision} />}
  </section>
}


