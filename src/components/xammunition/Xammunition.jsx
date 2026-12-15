import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocalStorage } from '../../hooks/useLocalStorage'
import { HEADER_CTA_HREF } from '../../utils/constants'
import crSource from '../../../content/raw/cr.txt?raw'
import campusPhoto from './xlri-campus.webp'
import ThemeToggle from '../ThemeToggle'
import PreparationMirror from './PreparationMirror'
import RcPractice from './RcPractice'
import { dailyQuestions, examCountdown, formatDay, indiaDate, OUTCOMES, parseCrLinks, rcScore, scoreDay } from './practice'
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

function SessionHistory({ records, rcRecords, onSelect, onSelectRc, exams, onReview }) {
  const days = [
    ...Object.keys(records).map((day) => ({ day, type: 'CR', score: scoreDay(records[day]) })),
    ...Object.keys(rcRecords).map((day) => ({ day, type: 'RC', score: rcScore(rcRecords[day]) })),
  ].sort((a, b) => b.day.localeCompare(a.day))
  return (
    <section className="xam-panel" aria-labelledby="xam-history-title">
      <div className="xam-heading">
        <div>
          <h2 id="xam-history-title">Session history</h2>
          <p>Review your XAT practice sessions and daily GMAT Club RC and CR results.</p>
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
          {days.map(({ day, type, score }) => (
            <li key={type + day}>
              <div><strong>GMAT Club {type} · <time dateTime={day}>{formatDay(day)}</time></strong>
                <p>{type === 'RC' ? score.count + ' passages logged' : score.marked + ' questions marked'} · {score.accuracy} accuracy</p>
              </div>
              <button type="button" onClick={() => (type === 'RC' ? onSelectRc : onSelect)(day)}>Review {type} day</button>
            </li>
          ))}
        </ul>
      ) : !exams.length && <p className="xam-empty">Complete an XAT session or log a GMAT Club result to start your history.</p>}
    </section>
  )
}

export default function Xammunition({ onBack, isDark, onToggleTheme }) {
  const [tab, setTab] = useState('rc')
  const [today, setToday] = useState(indiaDate)
  const [selectedDay, setSelectedDay] = useState(null)
  const [selectedRcDay, setSelectedRcDay] = useState(null)
  const [rcRecords, setRcRecords] = useLocalStorage('roar-xammunition-gmat-rc-v1', {})
  const [records, setRecords] = useLocalStorage('roar-xammunition-gmat-cr-v1', {})
  const [exams, setExams] = useLocalStorage('roar-xammunition-dm-history-v1', [])
  const [examReview, setExamReview] = useState(null)
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement))
  const [fullscreenError, setFullscreenError] = useState('')
  const day = selectedDay ?? today
  const rcDay = selectedRcDay ?? today

  useEffect(() => {
    const refresh = () => setToday(indiaDate())
    const id = window.setInterval(refresh, 1000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
      setFullscreenError('')
    }
    document.addEventListener('fullscreenchange', syncFullscreen)
    return () => document.removeEventListener('fullscreenchange', syncFullscreen)
  }, [])

  async function toggleFullscreen() {
    setFullscreenError('')
    try {
      // Use the same fullscreen root as XAT Practice so its exam portal stays visible.
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setFullscreenError('Could not change full-screen mode.')
    }
  }

  function backToRoar() {
    if (document.fullscreenElement === document.documentElement) {
      document.exitFullscreen().catch(() => {})
    }
    onBack()
  }

  function saveRc(date, id, result) {
    setRcRecords((previous) => ({ ...previous, [date]: { ...previous[date], [id]: result } }))
  }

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
        <button type="button" onClick={backToRoar}>Back to Roar in VARC</button>
        <div className="xam-workspace-actions">
          <PreparationMirror exams={exams} crRecords={records} rcRecords={rcRecords} />
          <button type="button" onClick={toggleFullscreen} disabled={!document.fullscreenEnabled}
            title={document.fullscreenEnabled ? undefined : 'Full screen is unavailable in this browser'}>
            {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
          </button>
          <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
        </div>
        {fullscreenError && <small className="xam-fullscreen-error" role="status">{fullscreenError}</small>}
      </div>
      <div className="xam-page">
        <div className="xam-wrap">
          <header className="xam-hero">
            <img src={campusPhoto} alt="" width="1600" height="542" />
            <div className="xam-wordmark">
              <div className="xam-kicker">XAT VALR AND DM PRACTICE</div>
              <h1>
                Xammunition{' '}
                <span className="xam-byline">by <a href={HEADER_CTA_HREF} target="_blank" rel="noopener noreferrer">Mayank</a></span>
              </h1>
            </div>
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
              if (id === 'rc') setSelectedRcDay(null)
            }}>{label}</button>)}
          </nav>
          <Suspense fallback={<p className="xam-panel" role="status">Loading practice…</p>}>
          {tab === 'xat' && <XatPractice onComplete={(session) => setExams((previous) => [session, ...previous])} />}
          {tab === 'rc' && <RcPractice day={rcDay} today={today} results={rcRecords[rcDay] ?? {}} onSave={saveRc} onToday={() => setSelectedRcDay(null)} />}
          {tab === 'cr' && <CrPractice day={day} today={today} responses={records[day] ?? {}} onMark={mark} onToday={() => setSelectedDay(null)} />}
          {tab === 'history' && (examReview
            ? <XatReview session={examReview} onBack={() => setExamReview(null)} />
            : <SessionHistory records={records} rcRecords={rcRecords} exams={exams} onReview={setExamReview}
                onSelectRc={(date) => { setSelectedRcDay(date); setTab('rc') }}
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
