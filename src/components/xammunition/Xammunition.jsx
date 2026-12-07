import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocalStorage } from '../../hooks/useLocalStorage'
import crSource from '../../../content/raw/cr.txt?raw'
import campusPhoto from './xlri-campus.webp'
import rcPassages from './gmat-rc.json'
import { dailyQuestions, examCountdown, formatDay, indiaDate, OUTCOMES, parseCrLinks, scoreDay } from './practice'
import './xammunition.css'
import './dm-practice.css'

const XatPractice = lazy(() => import('./XatPractice'))
const XatReview = lazy(() => import('./XatPractice').then((module) => ({ default: module.XatReview })))
const crPool = parseCrLinks(crSource)
const RC_PAGE_SIZE = 20
const tabs = [
  ['xat', 'XAT practice'],
  ['rc', 'GMAT Club RC'],
  ['cr', 'GMAT Club CR'],
  ['history', 'Session history'],
]

function RcDirectory() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const query = search.trim().toLowerCase()
  const matches = rcPassages.filter(({ number, title }) => String(number) === query || title.toLowerCase().includes(query))
  const pages = Math.max(1, Math.ceil(matches.length / RC_PAGE_SIZE))
  const visible = matches.slice(page * RC_PAGE_SIZE, (page + 1) * RC_PAGE_SIZE)

  return (
    <section className="xam-panel" aria-labelledby="xam-rc-title">
      <div className="xam-heading">
        <div>
          <h2 id="xam-rc-title">GMAT Club RC</h2>
          <p>Browse and open a passage on GMAT Club.</p>
        </div>
        <label className="xam-search">
          Search passages
          <input type="search" value={search} placeholder="Title or number" onChange={(event) => {
            setSearch(event.target.value)
            setPage(0)
          }} />
        </label>
      </div>
      <p className="xam-meta" aria-live="polite">{matches.length} {matches.length === 1 ? 'passage' : 'passages'}</p>
      {visible.length > 0 ? (
        <ul className="xam-rc-grid">
          {visible.map(({ number, title, url }) => (
            <li key={number}>
              <a href={url} target="_blank" rel="noopener noreferrer">
                <span className="xam-item-number">{number}</span>
                <span>{title}</span>
                <span aria-hidden="true" className="xam-external">↗</span>
              </a>
            </li>
          ))}
        </ul>
      ) : <p className="xam-empty">No passages match your search.</p>}
      {pages > 1 && (
        <div className="xam-pagination">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span aria-live="polite">Page {page + 1} of {pages}</span>
          <button type="button" disabled={page === pages - 1} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </section>
  )
}

function DayMetrics({ score }) {
  return (
    <dl className="xam-metrics">
      <div><dt>Correct</dt><dd>{score.correct}</dd></div>
      <div><dt>Wrong</dt><dd>{score.wrong}</dd></div>
      <div><dt>Skipped</dt><dd>{score.skipped}</dd></div>
      <div><dt>Accuracy</dt><dd>{score.accuracy}</dd></div>
    </dl>
  )
}

function CrPractice({ day, today, responses, onMark, onToday }) {
  const questions = dailyQuestions(crPool, day)
  const score = scoreDay(responses)
  const past = day !== today

  return (
    <section className="xam-panel" aria-labelledby="xam-cr-title">
      <div className="xam-heading">
        <div>
          <h2 id="xam-cr-title">GMAT Club CR</h2>
          <p>{formatDay(day)} · {past ? 'Past practice' : 'Daily practice'}. A new set starts at midnight IST.</p>
        </div>
        {past && <button type="button" onClick={onToday}>Go to today</button>}
      </div>
      <DayMetrics score={score} />
      <p className="xam-meta" aria-live="polite">{score.marked} of {questions.length} marked. Accuracy uses correct and wrong responses.</p>
      <ol className="xam-cr-list">
        {questions.map(({ id, title, url }, index) => (
          <li key={id}>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <span className="xam-item-number">{index + 1}</span>
              <span>{title} <span aria-hidden="true" className="xam-external">↗</span></span>
            </a>
            <div className="xam-outcomes" role="group" aria-label={'Mark question ' + (index + 1)}>
              {OUTCOMES.map((outcome) => (
                <button key={outcome} type="button" data-outcome={outcome.toLowerCase()}
                  aria-pressed={responses[id] === outcome} onClick={() => onMark(id, outcome)}>
                  {outcome}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <p className="xam-meta">Your CR record is saved in this browser.</p>
    </section>
  )
}

function SessionHistory({ records, onSelect, exams, onReview }) {
  const days = Object.keys(records).sort().reverse()
  return (
    <section className="xam-panel" aria-labelledby="xam-history-title">
      <div className="xam-heading">
        <div>
          <h2 id="xam-history-title">Session history</h2>
          <p>Review your XAT practice sessions and daily GMAT Club CR records.</p>
        </div>
      </div>
      {exams.length > 0 && <ul className="xam-days">
        {exams.map((session, i) => (
          <li key={i}>
            <div><strong>{session.label ?? 'Decision Making'} · {formatDay(indiaDate(Date.parse(session.completedAt)))}</strong>
              <p>{session.score} / {session.correct + session.wrong + session.skipped} · {session.correct} correct · {session.wrong} wrong</p>
            </div>
            <button type="button" onClick={() => onReview(session)}>Review session</button>
          </li>
        ))}
      </ul>}
      {days.length ? (
        <ul className="xam-days">
          {days.map((day) => {
            const score = scoreDay(records[day])
            return (
              <li key={day}>
                <div><strong><time dateTime={day}>{formatDay(day)}</time></strong><p>{score.marked} marked · {score.accuracy} accuracy</p></div>
                <button type="button" onClick={() => onSelect(day)}>Review day</button>
              </li>
            )
          })}
        </ul>
      ) : !exams.length && <p className="xam-empty">Complete an XAT session or mark a CR question to start your history.</p>}
    </section>
  )
}

export default function Xammunition() {
  const [tab, setTab] = useState('rc')
  const [today, setToday] = useState(indiaDate)
  const [selectedDay, setSelectedDay] = useState(null)
  const [records, setRecords] = useLocalStorage('roar-xammunition-gmat-cr-v1', {})
  const [exams, setExams] = useLocalStorage('roar-xammunition-dm-history-v1', [])
  const [examReview, setExamReview] = useState(null)
  const day = selectedDay ?? today

  useEffect(() => {
    const refresh = () => setToday(indiaDate())
    const id = window.setInterval(refresh, 1000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  function mark(id, outcome) {
    setRecords((previous) => {
      const next = { ...previous }
      const responses = { ...next[day] }
      if (responses[id] === outcome) delete responses[id]
      else responses[id] = outcome
      if (Object.keys(responses).length) next[day] = responses
      else delete next[day]
      return next
    })
  }

  return (
    <div className="xam-page">
      <div className="xam-wrap">
        <header className="xam-hero">
          <img src={campusPhoto} alt="" width="1600" height="542" />
          <div className="xam-kicker">XAT practice</div>
          <h1>Xammunition</h1>
          <p>Practise reading comprehension and critical reasoning with the GMAT Club question bank.</p>
          <div className="xam-countdown">
            <strong>{examCountdown(today)}</strong>
            <span>XAT 2027 · <time dateTime="2027-01-03T14:00:00+05:30">3 January 2027, 2 pm IST</time></span>
          </div>
        </header>
        <nav className="xam-nav" aria-label="Xammunition sections">
          {tabs.map(([id, label]) => <button type="button" key={id} aria-pressed={tab === id} onClick={() => {
            setTab(id)
            setExamReview(null)
            if (id === 'cr') setSelectedDay(null)
          }}>{label}</button>)}
        </nav>
        <Suspense fallback={<p className="xam-panel" role="status">Loading practice…</p>}>
        {tab === 'xat' && <XatPractice onComplete={(session) => setExams((previous) => [session, ...previous])} />}
        {tab === 'rc' && <RcDirectory />}
        {tab === 'cr' && <CrPractice day={day} today={today} responses={records[day] ?? {}} onMark={mark} onToday={() => setSelectedDay(null)} />}
        {tab === 'history' && (examReview
          ? <XatReview session={examReview} onBack={() => setExamReview(null)} />
          : <SessionHistory records={records} exams={exams} onReview={setExamReview}
              onSelect={(date) => { setSelectedDay(date); setTab('cr') }} />)}
        </Suspense>
        <p className="xam-credit">
          <a href="https://commons.wikimedia.org/wiki/File:Xlri_Campus,_Jamshedpur.jpg" target="_blank" rel="noopener noreferrer">XLRI Jamshedpur campus photo by Shahbaz26</a>
          {' · '}<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> · Cropped in display
        </p>
      </div>
    </div>
  )
}
