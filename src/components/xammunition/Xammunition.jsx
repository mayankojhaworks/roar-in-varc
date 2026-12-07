import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLocalStorage } from '../../hooks/useLocalStorage'
import { HEADER_CTA_HREF } from '../../utils/constants'
import crSource from '../../../content/raw/cr.txt?raw'
import campusPhoto from './xlri-campus.webp'
import rcPassages from './gmat-rc.json'
import { DAILY_RC_COUNT, dailyQuestions, examCountdown, formatDay, indiaDate, OUTCOMES, parseCrLinks, scoreDay } from './practice'
import './xammunition.css'
import './dm-practice.css'

const XatPractice = lazy(() => import('./XatPractice'))
const XatReview = lazy(() => import('./XatPractice').then((module) => ({ default: module.XatReview })))
const crPool = parseCrLinks(crSource)
const tabs = [
  ['xat', 'XAT practice'],
  ['rc', 'GMAT Club RC'],
  ['cr', 'GMAT Club CR'],
  ['history', 'Session history'],
]

function RcPractice({ today }) {
  const passages = dailyQuestions(rcPassages, today, DAILY_RC_COUNT)

  return (
    <section className="xam-panel xam-rc-panel" aria-labelledby="xam-rc-title">
      <div className="xam-heading">
        <div>
          <h2 id="xam-rc-title">GMAT Club RC</h2>
          <p>{passages.length} passages for <time dateTime={today}>{formatDay(today)}</time>. A new set starts at midnight IST.</p>
        </div>
      </div>
      <ul className="xam-rc-grid">
        {passages.map(({ id, title, url }) => (
          <li key={id}>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <span>{title}</span>
              <span aria-hidden="true" className="xam-external">↗︎</span>
              <span className="xam-rc-sr"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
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

export default function Xammunition({ onBack }) {
  const backButton = useRef(null)
  const [tab, setTab] = useState('rc')
  const [today, setToday] = useState(indiaDate)
  const [selectedDay, setSelectedDay] = useState(null)
  const [records, setRecords] = useLocalStorage('roar-xammunition-gmat-cr-v1', {})
  const [exams, setExams] = useLocalStorage('roar-xammunition-dm-history-v1', [])
  const [examReview, setExamReview] = useState(null)
  const day = selectedDay ?? today

  useEffect(() => {
    backButton.current?.focus({ preventScroll: true })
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
    <section className="xam-workspace" aria-label="Xammunition">
      <div className="xam-workspace-bar">
        <button type="button" ref={backButton} onClick={onBack}>Back to Roar in VARC</button>
      </div>
      <div className="xam-page">
        <div className="xam-wrap">
          <header className="xam-hero">
            <img src={campusPhoto} alt="" width="1600" height="542" />
            <div className="xam-kicker">XAT VALR AND DM PRACTICE</div>
            <h1>
              Xammunition{' '}
              <span className="xam-byline">by <a href={HEADER_CTA_HREF} target="_blank" rel="noopener noreferrer">Mayank</a></span>
            </h1>
            <p>Practise XAT past papers, or work through the daily reading comprehension and critical reasoning sets from GMAT Club.</p>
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
          {tab === 'rc' && <RcPractice today={today} />}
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
    </section>
  )
}
