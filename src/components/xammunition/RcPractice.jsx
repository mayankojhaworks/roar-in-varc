import { useLayoutEffect, useRef, useState } from 'react'
import rcPassages from './gmat-rc.json'
import { DAILY_RC_COUNT, dailyQuestions, formatDay, rcScore } from './practice'

function RcResultForm({ passage, dialog, onSave }) {
  const [total, setTotal] = useState(passage.result?.total ?? '')
  const [correct, setCorrect] = useState(passage.result?.correct ?? 0)
  const percent = total ? Math.round(correct / total * 100) : null

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      if (!total) return
      onSave(passage.id, { total, correct })
      dialog.current.close()
    }}>
      <h2 id="xam-rc-log-title">Log passage result</h2>
      <p>{passage.title}</p>
      <label className="xam-rc-total">
        Questions in passage
        <select required value={total} onChange={(event) => {
          const count = Number(event.target.value)
          setTotal(count || '')
          setCorrect((old) => Math.min(old, count))
        }}>
          <option value="">Choose total</option>
          {[2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <div className="xam-rc-slider">
        <div><label htmlFor="xam-rc-correct">Correct answers</label>
          <output htmlFor="xam-rc-correct" aria-live="polite">{total ? correct + ' of ' + total + ' · ' + percent + '%' : '—'}</output></div>
        <input type="range" id="xam-rc-correct" min="0" max={total || 5} step="1" value={correct} disabled={!total}
          onChange={(event) => setCorrect(Number(event.target.value))} />
      </div>
      <div className="xam-dialog-actions">
        <button type="button" onClick={() => dialog.current.close()}>Cancel</button>
        <button type="submit" className="xam-dialog-primary" disabled={!total}>Save result</button>
      </div>
    </form>
  )
}

export default function RcPractice({ day, today, results, onSave, onToday }) {
  const passages = dailyQuestions(rcPassages, day, DAILY_RC_COUNT)
  const [editing, setEditing] = useState(null)
  const dialog = useRef(null)
  const score = rcScore(results)
  useLayoutEffect(() => {
    if (editing && !dialog.current.open) dialog.current.showModal()
  }, [editing])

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
      <ul className="xam-rc-grid">
        {passages.map((passage) => {
          const result = results[passage.id]
          const percent = result && Math.round(result.correct / result.total * 100)
          return (
            <li key={passage.id}>
              <a href={passage.url} target="_blank" rel="noopener noreferrer">
                <span>{passage.title}</span>
                <span aria-hidden="true" className="xam-external">↗︎</span>
                <span className="xam-rc-sr"> (opens in a new tab)</span>
              </a>
              <button type="button" className="xam-rc-result" aria-label={(result ? 'Edit result for ' : 'Log result for ') + passage.title}
                onClick={() => setEditing({ ...passage, result, day })}>
                {result ? percent + '% · ' + result.correct + '/' + result.total + ' correct' : 'Log result'}
              </button>
            </li>
          )
        })}
      </ul>
      <dialog className="xam-dialog xam-rc-editor" ref={dialog} aria-labelledby="xam-rc-log-title" onClose={() => setEditing(null)}>
        {editing && <RcResultForm key={editing.id} passage={editing} dialog={dialog} onSave={(id, result) => onSave(editing.day, id, result)} />}
      </dialog>
    </section>
  )
}
