import { lazy, Suspense, useEffect, useState } from 'react'
import { useTrackingClock } from '../../hooks/useTrackingClock'
import { editTrackingRecord, isTrackingLocked, trackingValue } from '../../utils/tracking'
import { HEADER_CTA_HREF } from '../../utils/constants'
// Preserve the exact launch rotation independently of the main site’s CR feed.
import crSource from './gmat-cr-rotation-v1.txt?raw'
import campusPhoto from './xlri-campus.webp'
import ThemeToggle from '../ThemeToggle'
import FullscreenToggle from '../FullscreenToggle'
import PreparationMirror from './PreparationMirror'
import RcPractice from './RcPractice'
import DailyPracticeArchive from './DailyPracticeArchive'
import { availablePracticeDay, dailyQuestions, examCountdown, formatDay, indiaDate, OUTCOMES, parseCrLinks, rcScore, scoreDay } from './practice'
import { hasLegacyHistory, useXammunitionStore } from './sessionStore'
import './xammunition.css'
import './dm-practice.css'
import './review.css'
import './analytics.css'

const XatPractice = lazy(() => import('./XatPractice'))
const XatSessionHistory = lazy(() => import('./XatSessionHistory'))
const PerformanceAnalytics = lazy(() => import('./PerformanceAnalytics'))
const RevisionQueue = lazy(() => import('./RevisionQueue'))
const XatReview = lazy(() => import('./XatPractice').then((module) => ({ default: module.XatReview })))
const crPool = parseCrLinks(crSource)
const tabs = [
  ['xat', 'XAT practice'],
  ['rc', 'GMAT Club RC'],
  ['cr', 'GMAT Club CR'],
  ['history', 'Session history'],
  ['analytics', 'Performance Analytics'],
  ['revision', 'Revision Queue'],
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

function CrPractice({ day, today, responses, onMark }) {
  const questions = dailyQuestions(crPool, day)
  const score = scoreDay(responses)
  const past = day !== today
  const now = useTrackingClock(Object.values(responses).map((record) => record?.editUntil))

  return (
    <section className="xam-panel" aria-labelledby="xam-cr-title">
      <div className="xam-heading">
        <div>
          <h2 id="xam-cr-title">GMAT Club CR</h2>
          <p>{formatDay(day)} · {past ? 'Past practice' : 'Daily practice'}. A new set starts at midnight IST.</p>
        </div>
      </div>
      <DayMetrics score={score} />
      <p className="xam-meta" aria-live="polite">{score.marked} of {questions.length} marked. Accuracy uses correct and wrong responses.</p>
      <ol className="xam-cr-list">
        {questions.map(({ id, title, url }, index) => {
          const value = trackingValue(responses[id])
          const locked = isTrackingLocked(responses[id], now)
          return <li key={id}>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <span className="xam-item-number">{index + 1}</span>
              <span>{title} <span aria-hidden="true" className="xam-external">↗</span></span>
            </a>
            <div className="xam-outcomes tracking-control" role="group" aria-label={'Mark question ' + (index + 1)}
              data-tracking-locked={locked} data-tracking-tone={value?.toLowerCase()}>
              {OUTCOMES.map((outcome) => (
                <button key={outcome} type="button" data-outcome={outcome.toLowerCase()}
                  className={value === outcome ? 'tracking-value' : undefined} disabled={locked}
                  aria-pressed={value === outcome} onClick={() => onMark(id, outcome)}>
                  {outcome}
                </button>
              ))}
              {value && <small className="tracking-status">{locked ? 'Locked' : '10-second edit window'}</small>}
            </div>
          </li>
        })}
      </ol>
      <p className="xam-meta">Your CR record is saved in this browser.</p>
    </section>
  )
}

function SessionHistory({ records, rcRecords, today, onSelect, onSelectRc, store, onReview, onRevision }) {
  const days = [
    ...Object.keys(records).map((day) => ({ day, type: 'CR', score: scoreDay(records[day]) })).filter(({ score }) => score.marked),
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
      <XatSessionHistory exams={store.exams} reviews={store.reviews} positions={store.reviewPositions} onReview={onReview} onRevision={onRevision} />
      {days.length > 0 && <h3>GMAT Club history</h3>}
      {days.length ? (
        <ul className="xam-days">
          {days.map(({ day, type, score }) => (
            <li key={type + day}>
              <div><strong>GMAT Club {type} · <time dateTime={day}>{formatDay(day)}</time></strong>
                <p>{type === 'RC' ? score.count + ' passages logged' : score.marked + ' questions marked'} · {score.accuracy} accuracy</p>
              </div>
              {availablePracticeDay(day, today) ? <button type="button" onClick={() => (type === 'RC' ? onSelectRc : onSelect)(day)}>Review {type} day</button> : <small>Assignment unavailable</small>}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

export default function Xammunition({ scope, onBack, isDark, onToggleTheme }) {
  const [tab, setTab] = useState('rc')
  const [today, setToday] = useState(indiaDate)
  const [selectedDay, setSelectedDay] = useState(null)
  const { data, update, storageError, importLegacy } = useXammunitionStore(scope)
  const { cr: records, rc: rcRecords, exams, draft, legacyImported } = data
  const [importMessage, setImportMessage] = useState('')
  const [importing, setImporting] = useState(false)
  const [examReview, setExamReview] = useState(null)
  const [analyticsQuestion, setAnalyticsQuestion] = useState(null)
  const [revisionPreset, setRevisionPreset] = useState(null)
  const [revisionPlan, setRevisionPlan] = useState(null)

  function openRevision(preset) {
    setRevisionPreset(preset)
    setExamReview(null)
    setTab('revision')
  }

  function prepareRevision(plan) {
    setRevisionPlan(plan)
    setTab('xat')
  }
  const day = availablePracticeDay(selectedDay, today) ? selectedDay : today
  useEffect(() => {
    const refresh = () => setToday(indiaDate())
    const id = window.setInterval(refresh, 1000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  function saveTracking(kind, date, id, value) {
    update((previous) => {
      const byDay = previous[kind]
      const current = byDay[date]?.[id]
      const now = Date.now()
      const next = editTrackingRecord(current, typeof value === 'function' ? value(trackingValue(current)) : value, now)
      if (next === current) return previous
      return { ...previous, [kind]: { ...byDay, [date]: { ...byDay[date], [id]: next } } }
    })
  }

  async function restoreHistory() {
    const profile = scope === 'guest' ? 'this guest profile' : 'your signed-in account'
    if (!window.confirm('Import earlier Xammunition progress from this browser into ' + profile + '? Choose OK only if those records are yours.')) return
    setImporting(true)
    const error = await importLegacy()
    setImportMessage(error || 'Earlier progress imported.')
    setImporting(false)
  }

  return (
    <section className="xam-workspace" aria-label="Xammunition">
      <div className="xam-workspace-bar">
        <button type="button" onClick={onBack}>Back to Roar in VARC</button>
        <div className="xam-workspace-actions">
          <PreparationMirror exams={exams} crRecords={records} rcRecords={rcRecords} />
          <FullscreenToggle />
        </div>
        <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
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
              if (id === 'revision') setRevisionPreset(null)
            }}>{label}</button>)}
          </nav>
          {storageError && <p className="xam-empty" role="status">Browser storage is unavailable. New progress may be lost when you leave this page.</p>}
          {tab === 'history' && !examReview && !legacyImported && hasLegacyHistory(scope) &&
            <div className="xam-panel xam-dm-draft">
              <p>Earlier Xammunition progress is available in this browser.</p>
              <button type="button" disabled={importing} onClick={restoreHistory}>Import earlier progress</button>
            </div>}
          {tab === 'history' && importMessage && <p className="xam-meta" role="status">{importMessage}</p>}
          <Suspense fallback={<p className="xam-panel" role="status">Loading practice…</p>}>
          {tab === 'xat' && <XatPractice saved={draft} update={update} store={data} storageError={storageError}
            revisionPlan={revisionPlan} onClearRevision={() => setRevisionPlan(null)} onRevision={openRevision} />}
          {['rc', 'cr'].includes(tab) && <DailyPracticeArchive day={day} today={today} records={records} rcRecords={rcRecords} onSelect={setSelectedDay} />}
          {tab === 'rc' && <RcPractice day={day} today={today} results={rcRecords[day] ?? {}}
            onSave={(date, id, value) => saveTracking('rc', date, id, value)} />}
          {tab === 'cr' && <CrPractice day={day} today={today} responses={records[day] ?? {}}
            onMark={(id, outcome) => saveTracking('cr', day, id, (current) => current === outcome ? null : outcome)} />}
          {tab === 'analytics' && <>
            <div hidden={Boolean(examReview)}>
              <PerformanceAnalytics store={data} onRevision={openRevision} onReview={(session, questionId) => {
                setAnalyticsQuestion(questionId ?? null)
                setExamReview(session)
              }} />
            </div>
            {examReview && <XatReview key={examReview.sessionId} session={examReview}
              initialQuestionId={analyticsQuestion} store={data} update={update}
              onRevision={openRevision} onBack={() => setExamReview(null)} />}
          </>}
          {tab === 'revision' && <RevisionQueue key={JSON.stringify(revisionPreset)} store={data}
            preset={revisionPreset} onBuild={prepareRevision} />}
          {tab === 'history' && <>
            <div hidden={Boolean(examReview)}>
              <SessionHistory records={records} rcRecords={rcRecords} today={today} store={data} onReview={setExamReview} onRevision={openRevision}
                onSelectRc={(date) => { setSelectedDay(date); setTab('rc') }}
                onSelect={(date) => { setSelectedDay(date); setTab('cr') }} />
            </div>
            {examReview && <XatReview key={examReview.sessionId} session={examReview} store={data} update={update}
              onRevision={openRevision} onBack={() => setExamReview(null)} />}
          </>}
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
