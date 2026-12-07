import { useEffect, useRef } from 'react'
import { rcScore, scoreDay } from './practice'

const MIRROR_DURATION = 5000
const MIRROR_FADE = 200
const timeLabels = {
  rcPassage: 'XAT RC · per completed passage',
  rcQuestion: 'XAT RC · per question',
  standalone: 'Standalone VALR · per question',
  dmQuestion: 'Decision Making · per question',
}

function duration(seconds) {
  const whole = Math.round(seconds)
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0')
}

function summaries(exams, crRecords, rcRecords) {
  const observedTimes = exams.flatMap((session) => Object.values(session.times ?? {})).filter((value) => value > 0)
  const score = exams.length ? Math.round(exams.reduce((sum, session) => {
    return sum + session.score / (session.correct + session.wrong + session.skipped)
  }, 0) / exams.length * 100) + '%' : '—'
  const average = observedTimes.length ? duration(observedTimes.reduce((sum, value) => sum + value, 0) / observedTimes.length) : '—'
  const crDays = Object.values(crRecords).map(scoreDay)
  const crCorrect = crDays.reduce((count, day) => count + day.correct, 0)
  const crWrong = crDays.reduce((count, day) => count + day.wrong, 0)
  const rcDays = Object.values(rcRecords).map(rcScore)
  const rcSum = rcDays.reduce((sum, day) => sum + day.sum, 0)
  const rcTotal = rcDays.reduce((count, day) => count + day.count, 0)
  const accuracy = (correct, total) => total ? Math.round(correct / total * 100) + '%' : '—'
  const timings = Object.entries(timeLabels).map(([type, label]) => {
    let count = 0
    let seconds = 0
    for (const session of exams) {
      const values = session.timing?.[type]
      if (values) {
        count += values.count
        seconds += values.seconds
      } else if (type === 'dmQuestion' && (session.label ?? 'Decision Making') === 'Decision Making') {
        const legacyTimes = Object.values(session.times ?? {}).filter((value) => value > 0)
        count += legacyTimes.length
        seconds += legacyTimes.reduce((sum, value) => sum + value, 0)
      }
    }
    return [label, count ? duration(seconds / count) : '—']
  })
  return {
    metrics: [
      ['XAT sessions', exams.length],
      ['Average XAT score', score],
      ['Avg. XAT time per question', average],
      ['GMAT Club RC accuracy', rcTotal ? Math.round(rcSum / rcTotal) + '%' : '—'],
      ['GMAT Club CR accuracy', accuracy(crCorrect, crCorrect + crWrong)],
    ],
    timings,
    hasProgress: exams.length > 0 || rcDays.length > 0 || crDays.length > 0,
  }
}

export default function PreparationMirror({ exams, crRecords, rcRecords }) {
  const button = useRef(null)
  const dialog = useRef(null)
  const timer = useRef(null)
  const fadeTimer = useRef(null)
  const { metrics, timings, hasProgress } = summaries(exams, crRecords, rcRecords)

  useEffect(() => {
    const panel = dialog.current
    panel.dataset.auto = 'true'
    if (!panel.open) panel.showModal()
    timer.current = window.setTimeout(() => {
      if (!panel.open) return
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        panel.close()
        return
      }
      panel.dataset.closing = 'true'
      fadeTimer.current = window.setTimeout(() => panel.close(), MIRROR_FADE)
    }, MIRROR_DURATION)
    return () => {
      window.clearTimeout(timer.current)
      window.clearTimeout(fadeTimer.current)
    }
  }, [])

  function reset() {
    window.clearTimeout(timer.current)
    window.clearTimeout(fadeTimer.current)
    delete dialog.current.dataset.auto
    delete dialog.current.dataset.closing
    button.current.focus({ preventScroll: true })
  }

  return (
    <>
      <button type="button" ref={button} onClick={() => dialog.current.showModal()}>Preparation Mirror</button>
      <dialog className="xam-dialog xam-mirror" ref={dialog} onClose={reset} aria-labelledby="xam-mirror-title">
        <div className="xam-mirror-heading">
          <div>
            <h2 id="xam-mirror-title">Preparation Mirror</h2>
            <p>{hasProgress ? 'Your practice so far' : 'Complete a session or log a GMAT Club result to see your progress.'}</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()}>Close</button>
        </div>
        <dl className="xam-mirror-metrics">
          {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <dl className="xam-mirror-timings">
          {timings.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <div className="xam-mirror-progress" aria-hidden="true" />
      </dialog>
    </>
  )
}
