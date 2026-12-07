import { useId } from 'react'
import rcPassages from './gmat-rc.json'
import { DAILY_RC_COUNT, dailyQuestions, formatDay, rcPercent, rcScore } from './practice'

const accuracyStops = [0, 20, 40, 50, 60, 80, 100]

function AccuracySlider({ passage, result, stopsId, onSave }) {
  const id = useId()
  const percent = result == null ? null : rcPercent(result)
  const stop = accuracyStops.findIndex((value, index) => {
    const next = accuracyStops[index + 1]
    return next === undefined || (percent ?? 0) < (value + next) / 2
  })

  return (
    <div className="xam-rc-slider" data-logged={percent !== null}>
      <div>
        <label htmlFor={id}>% correct<span className="xam-rc-sr"> for {passage.title}</span></label>
        <output htmlFor={id}>{percent === null ? '—' : Math.round(percent) + '%'}</output>
      </div>
      <input type="range" id={id} min={0} max={accuracyStops.length - 1} step={1} value={stop} list={stopsId}
        aria-valuetext={percent === null ? 'Unlogged' : Math.round(percent) + '% correct'}
        onChange={(event) => onSave(accuracyStops[Number(event.currentTarget.value)])}
        onClick={(event) => {
          // A click at the starting position can log 0% without changing the native input.
          if (percent === null) onSave(accuracyStops[Number(event.currentTarget.value)])
        }}
        onKeyDown={(event) => {
          if (percent === null && ['Home', 'ArrowLeft', 'ArrowDown', 'Enter', ' '].includes(event.key)) {
            event.preventDefault()
            onSave(0)
          }
        }} />
    </div>
  )
}

export default function RcPractice({ day, today, results, onSave, onToday }) {
  const passages = dailyQuestions(rcPassages, day, DAILY_RC_COUNT)
  const stopsId = useId()
  const score = rcScore(results)

  return (
    <section className="xam-panel xam-rc-panel" aria-labelledby="xam-rc-title">
      <div className="xam-heading">
        <div>
          <h2 id="xam-rc-title">GMAT Club RC</h2>
          <p>{passages.length} passages · <time dateTime={day}>{formatDay(day)}</time>{day === today && ' · New set at midnight IST'}</p>
        </div>
        {day !== today && <button type="button" onClick={onToday}>Back to today</button>}
        {day === today && score.count > 0 && <p className="xam-rc-summary" aria-live="polite">{score.count}/{passages.length} logged · {score.accuracy} accuracy</p>}
      </div>
      <datalist id={stopsId}>
        {accuracyStops.map((percent, index) => <option key={percent} value={index} />)}
      </datalist>
      <ul className="xam-rc-grid">
        {passages.map((passage) => (
          <li key={passage.id}>
            <a href={passage.url} target="_blank" rel="noopener noreferrer">
              <span>{passage.title}</span>
              <span aria-hidden="true" className="xam-external">↗︎</span>
              <span className="xam-rc-sr"> (opens in a new tab)</span>
            </a>
            <AccuracySlider passage={passage} result={results[passage.id]} stopsId={stopsId}
              onSave={(percent) => onSave(day, passage.id, percent)} />
          </li>
        ))}
      </ul>
    </section>
  )
}
