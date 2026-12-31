import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { questionCategory } from './diagnostics'
import { sections } from './questionBank'
import { practiceMarking, timerPresets } from './testSetup'

export default function TestBridge({ plan, onCancel, onStart }) {
  const dialog = useRef(null)
  const heading = useRef(null)
  const [page, setPage] = useState(1)
  const [attemptMode, setAttemptMode] = useState(plan.attemptMode ?? (plan.type === 'full-paper' ? 'mock' : 'practice'))
  const [timer, setTimer] = useState(String(plan.minutes))
  const [custom, setCustom] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [waitEnabled, setWaitEnabled] = useState(false)
  const [waitUntil, setWaitUntil] = useState(null)
  const [now, setNow] = useState(0)
  const fullPaper = plan.type === 'full-paper'
  const waiting = fullPaper && waitEnabled
  const remaining = waitUntil === null ? null : Math.max(0, Math.ceil((waitUntil - now) / 1000))
  const [error, setError] = useState('')
  const minutes = timer === 'custom' ? Number(custom) : Number(timer)
  const validTimer = Number.isSafeInteger(minutes) && (timer === 'custom' ? minutes >= 1 && minutes <= 999 : minutes >= 0)
  const breakdown = new Map()
  for (const question of plan.questions) {
    const section = question.set.section ?? 'DM'
    const topic = questionCategory(question)
    const id = section + ':' + topic
    const row = breakdown.get(id) ?? { section, topic, count: 0 }
    row.count++
    breakdown.set(id, row)
  }
  const count = plan.questions.length
  const years = [...new Set(plan.questions.map(({ set }) => set.year))].sort((a, b) => a - b)

  useLayoutEffect(() => {
    const node = dialog.current
    if (!node.open) node.showModal()
    return () => {
      if (node.open) node.close()
    }
  }, [])

  useLayoutEffect(() => {
    heading.current.focus()
    dialog.current.scrollTop = 0
  }, [page])

  useEffect(() => {
    if (waitUntil === null) return
    const tick = () => setNow(Date.now())
    tick()
    const interval = window.setInterval(tick, 250)
    return () => window.clearInterval(interval)
  }, [waitUntil])

  function agree(checked) {
    setAgreed(checked)
    if (checked && waiting) {
      const at = Date.now()
      setNow(at)
      setWaitUntil(at + 8 * 60 * 1000)
    } else {
      setWaitUntil(null)
    }
  }

  function start(event) {
    event.preventDefault()
    if (page !== 2 || !agreed || !validTimer || (waiting && (waitUntil === null || Date.now() < waitUntil))) return
    if (!onStart(minutes, attemptMode)) setError('A saved session may already be open. Cancel and check your practice setup.')
  }

  function back() {
    agree(false)
    setError('')
    setPage(1)
  }

  return <dialog className="xam-dialog xam-test-bridge" ref={dialog} aria-labelledby="xam-test-bridge-title"
    onCancel={(event) => { event.preventDefault(); onCancel() }}>
    <form onSubmit={start}>
      <p className="xam-test-step">Step {page} of 2</p>
      <h2 id="xam-test-bridge-title" tabIndex={-1} ref={heading}>{page === 1 ? 'Test instructions' : 'Confirm your test'}</h2>
      <p>{plan.label}</p>
      {page === 1 ? <>
        <fieldset className="xam-test-mode"><legend>Attempt mode</legend>
          <label><input type="radio" checked={attemptMode === 'practice'} onChange={() => setAttemptMode('practice')} /> Practice Mode · Check answers during the session</label>
          <label><input type="radio" checked={attemptMode === 'mock'} onChange={() => setAttemptMode('mock')} /> Mock Mode · Answers after submission</label>
        </fieldset>
        {fullPaper && <label className="xam-test-agree xam-test-wait-toggle">
          <input type="checkbox" checked={waitEnabled} onChange={event => setWaitEnabled(event.target.checked)} />
          Enable 8-minute pre-test waiting period
        </label>}
        <table className="xam-test-rules">
          <caption>Practice marking scheme</caption>
          <tbody>
            <tr><th scope="row">Correct answer</th><td>+{practiceMarking.correct} mark</td></tr>
            <tr><th scope="row">Wrong answer</th><td>−{Math.abs(practiceMarking.wrong)} marks</td></tr>
            <tr><th scope="row">Unanswered</th><td>{practiceMarking.skipped} marks</td></tr>
          </tbody>
        </table>
        <ul className="xam-test-instructions">
          <li>{attemptMode === 'practice' ? 'Check each answer when ready. Skipping or marking for review requires a reason; the timer pauses while you write.' : 'Use the question palette to move between questions. You can change, clear, or flag an answer before submission.'}</li>
          <li>A countdown submits your test when time runs out. In count-up mode, submit when you’re ready.</li>
          <li>Use <strong>Save &amp; exit</strong> to pause. Resuming keeps your answers, order, and recorded time.</li>
          <li>Questions may appear in a different order on a fresh attempt. Linked questions stay together.</li>
        </ul>
        <div className="xam-test-actions">
          <button type="button" onClick={onCancel}>Cancel</button>
          <button type="button" className="xam-test-primary" onClick={() => setPage(2)}>Continue</button>
        </div>
      </> : <>
        <dl className="xam-test-facts">
          <div><dt>Attempt mode</dt><dd>{attemptMode === 'practice' ? 'Practice' : 'Mock'}</dd></div>
          <div><dt>Selected questions</dt><dd>{count}</dd></div>
          <div><dt>Topics</dt><dd>{breakdown.size}</dd></div>
          <div><dt>Paper {years.length === 1 ? 'year' : 'years'}</dt><dd>{years.join(', ')}</dd></div>
        </dl>
        <div className="xam-test-topics" tabIndex={0} role="region" aria-label="Selected topics">
          <table className="xam-test-rules">
            <thead><tr><th scope="col">Topic</th><th scope="col">Questions</th></tr></thead>
            <tbody>{[...breakdown].map(([id, row]) => <tr key={id}>
              <th scope="row">{sections[row.section]} · {row.topic}</th><td>{row.count}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="xam-test-timer">
          <label>Session timer <select value={timer} onChange={(event) => setTimer(event.target.value)}>
            <option value="0">Count up</option>
            {timerPresets.map((value) => <option value={value} key={value}>{value} minutes</option>)}
            <option value="custom">Custom duration</option>
          </select></label>
          {timer === 'custom' && <label>Minutes <input type="number" min="1" max="999" step="1" value={custom}
            onChange={(event) => setCustom(event.target.value)} required /></label>}
          <p>{validTimer && minutes ? 'The countdown begins when you start the test.' : 'The timer starts when you begin the test.'}</p>
        </div>
        <label className="xam-test-agree">
          <input type="checkbox" checked={agreed} onChange={(event) => agree(event.target.checked)} />
          I have read the instructions and am ready to begin.
        </label>
        {waiting && agreed && remaining !== null && <div className="xam-test-wait">
          <p role="status">{remaining > 0 ? 'Your test is not yet available. You can start in:' : 'You can now start the test.'}</p>
          {remaining > 0 && <strong className="xam-test-countdown" role="timer" aria-label="Time until test opens">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</strong>}
        </div>}
        {error && <p role="alert">{error}</p>}
        <div className="xam-test-actions">
          <button type="button" onClick={onCancel}>Cancel</button>
          <button type="button" onClick={back}>Back</button>
          <button type="submit" className="xam-test-primary" disabled={!agreed || !validTimer || (waiting && remaining !== 0)}>Begin test</button>
        </div>
      </>}
    </form>
  </dialog>
}
