import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { createDraft, elapsedAt, openVisit, recordFlag, recordResponse, recordTime } from './sessionRecording'
import { papers, questionList, sections, sets } from './questionBank'
import { buildAttemptIndex, clock, describeExposure } from './reviewData'
import { AttemptReasons } from './ReasonBank'
import ReviewWorkspace from './ReviewWorkspace'
import AnalysisTransition from './AnalysisTransition'
import TestBridge from './TestBridge'
import { defaultTestMinutes, practiceMarking, shuffledTest, timerPresets } from './testSetup'
import './test-bridge.css'

const letters = 'ABCDE'

function sessionLabel(questions) {
  const types = new Set(questions.map((question) => question.set.section ?? 'DM'))
  return types.size > 1 ? 'VALR and Decision Making' : sections[[...types][0]]
}

function scoreQuestions(questions, answers) {
  let correct = 0
  let wrong = 0
  for (const question of questions) {
    if (answers[question.id] === question.answer) correct++
    else if (answers[question.id]) wrong++
  }
  return { correct, wrong, skipped: questions.length - correct - wrong, score: correct * practiceMarking.correct + wrong * practiceMarking.wrong }
}

function sessionTiming(questions, run) {
  const timing = {}
  const rcSets = new Map()
  const add = (type, seconds) => {
    if (!seconds) return
    const previous = timing[type] ?? { count: 0, seconds: 0 }
    timing[type] = { count: previous.count + 1, seconds: previous.seconds + seconds }
  }
  for (const question of questions) {
    const { set, id } = question
    const seconds = run.times[id] ?? 0
    if (set.category === 'Reading Comprehension') {
      add('rcQuestion', seconds)
      if (run.answers[id]) {
        const passage = rcSets.get(set.id) ?? { answered: 0, seconds: 0, total: set.questions.length }
        passage.answered++
        passage.seconds += seconds
        rcSets.set(set.id, passage)
      }
    } else if (set.section !== 'VALR') add('dmQuestion', seconds)
    else if (!set.passage.length) add('standalone', seconds)
  }
  for (const { answered, total, seconds } of rcSets.values()) {
    if (answered === total) add('rcPassage', seconds)
  }
  return timing
}

function Paragraphs({ lines, verse = false }) {
  if (verse) return <div className="xam-valr-poem">{lines.join('\n')}</div>
  const blocks = []
  let rows = []
  const flush = () => {
    if (!rows.length) return
    blocks.push({ rows })
    rows = []
  }
  for (const line of lines) {
    if (line.startsWith('Train Numbers') && line.includes(' | ')) flush()
    if (line.includes(' | ')) {
      rows.push(line.split(' | '))
    } else {
      flush()
      if (line.trim()) blocks.push({ line })
    }
  }
  flush()
  return blocks.map((block, i) => block.rows ? (
    <div className="xam-dm-table" key={i} tabIndex={0} aria-label={block.rows[0][0].startsWith('Train Numbers') ? 'Train timetable' : 'Activity data'}>
      <table>
        <thead><tr>{block.rows[0].map((cell, j) => <th scope="col" key={j}>{cell}</th>)}</tr></thead>
        <tbody>{block.rows.slice(1).map((row, j) => <tr key={j}>{row.map((cell, k) => (
          k === 0 ? <th scope="row" key={k}>{cell}</th> : <td key={k}>{cell}</td>
        ))}</tr>)}</tbody>
      </table>
    </div>
  ) : (
    renderPassageLine(block.line, i)
  ))
}

function renderPassageLine(line, key) {
  const image = line.match(/^\{\{VALR_IMAGE:(\d{4}-q\d+-cartoon\.(?:png|jpg))\}\}$/)
  if (image) {
    return <figure className="xam-valr-figure" key={key}>
      <img src={import.meta.env.BASE_URL + 'xammunition/valr/' + image[1]} alt="Cartoon for this question" />
    </figure>
  }
  return <p key={key}>{line}</p>
}

function ReasonDialog({ pending, onCancel, onSave }) {
  const dialog = useRef(null)
  const [value,setValue] = useState('')
  const [error,setError] = useState('')
  useLayoutEffect(() => { dialog.current.showModal() }, [])
  return <dialog ref={dialog} className="xam-dm-confirm xam-reason-dialog" aria-label="Reason for leaving question" onCancel={event => {event.preventDefault();onCancel()}}>
    <form onSubmit={event => {event.preventDefault();if(value.trim()&&!onSave(value.trim()))setError('Could not save. Check browser storage and retry.')}}>
      <h2>{pending.action === 'skip' ? 'Why are you skipping?' : 'Why are you marking for review?'}</h2>
      <p>The timer is paused while you write.</p>
      <label>Your reason (required)<textarea autoFocus required value={value} onChange={event => setValue(event.target.value)} rows={3} /></label>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={onCancel}>Cancel</button>
      <button type="submit" disabled={!value.trim()} className="xam-dm-primary">Save reason &amp; continue</button>
    </form>
  </dialog>
}

function Exam({ run, questions, seconds, storageError, completionError, store, pendingReason, onReasonCancel, onReasonSave, onChoose, onCheck, onSkip, onJump, onFlag, onExit, onSubmit }) {
  const confirm = useRef(null)
  const content = useRef(null)
  const stem = useRef(null)
  const palette = useRef(null)
  const navigation = useRef(null)
  const question = questions[run.index]
  const choice = run.answers[question.id]
  const flagged = run.flags[question.id]
  const practice = run.attemptMode === 'practice'
  const checked = practice && Boolean(run.checked?.[question.id])
  const key = run.questions?.[question.id]?.answer ?? question.answer
  const remaining = questions.length - (practice ? Object.keys(run.checked ?? {}).length : Object.keys(run.answers).length)

  function jump(index) {
    if (index === run.index) return
    navigation.current = question.set.id === questions[index].set.id ? 'same' : 'new'
    onJump(index)
  }

  useLayoutEffect(() => {
    const background = document.getElementById('root')
    const wasInert = background.inert
    background.inert = true
    return () => { background.inert = wasInert }
  }, [])

  useLayoutEffect(() => {
    palette.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (navigation.current === 'new') content.current.scrollTop = 0
    if (navigation.current === 'same' && window.matchMedia('(max-width: 720px)').matches) {
      stem.current.scrollIntoView({ block: 'start' })
    }
    stem.current.focus({ preventScroll: true })
    navigation.current = null
  }, [run.index])

  return createPortal(
    <section className="xam-dm-exam" data-save-error={completionError} aria-label={sessionLabel(questions) + ' session'}>
      <header className="xam-dm-toolbar">
        <span>{practice ? 'Practice Mode' : 'Mock Mode'} · {run.limit ? 'Time left' : 'Elapsed'} · {clock(run.limit ? Math.ceil(run.limit - seconds) : seconds)}</span>
        {storageError && <span role="status">Browser storage is unavailable. Keep this page open to retain this attempt.</span>}
        <div>
          <button type="button" disabled={completionError} onClick={onExit}>Save &amp; exit</button>
          <button type="button" className="xam-dm-primary" onClick={() => completionError ? onSubmit() : confirm.current.showModal()}>{completionError ? 'Retry submission' : 'Submit session'}</button>
        </div>
      </header>
      {completionError && <p className="xam-completion-error" role="alert">Submission could not be saved. Your answers are still in memory. Keep this page open, enable browser storage or make space, and retry submission.</p>}
      <nav className="xam-dm-palette" aria-label="Question navigation" ref={palette}>
        {questions.map((item, i) => (
          <button type="button" key={item.id} aria-current={i === run.index ? 'true' : undefined}
            className={run.flags[item.id] ? 'xam-dm-flagged' : ''}
            disabled={completionError} data-answered={Boolean(practice ? run.checked?.[item.id] : run.answers[item.id])}
            aria-label={'Question ' + (i + 1) + ((practice ? run.checked?.[item.id] : run.answers[item.id]) ? ', answered' : ', unanswered') + (run.flags[item.id] ? ', flagged' : '')}
            onClick={() => jump(i)}>{i + 1}</button>
        ))}
      </nav>
      <div className={'xam-dm-content' + (question.set.passage.length ? '' : ' xam-xat-standalone')} ref={content} data-reflow={question.set.section === 'VALR' && question.set.year === 2025}>
        {question.set.passage.length > 0 && <section className="xam-dm-reading" tabIndex={0} key={question.set.id} aria-label={question.set.section === 'VALR' ? 'Passage' : 'Caselet'}>
          <Paragraphs lines={question.set.passage} verse={question.set.category === 'Poetry'} />
        </section>}
        <section className="xam-dm-question" key={question.id} aria-labelledby="xam-dm-number">
          <h2 id="xam-dm-number" tabIndex={-1} ref={stem}>Question {run.index + 1} of {questions.length}</h2>
          <Paragraphs lines={question.body} />
          <fieldset>
            <legend className="xam-dm-sr">Answer options</legend>
            {question.options.map((option, i) => (
              <label key={letters[i]} className="xam-dm-option">
                <strong className="xam-option-key">{letters[i]}.</strong>
                <input type="radio" name="xam-dm-answer" checked={choice === letters[i]} disabled={completionError || checked} onChange={() => onChoose(question.id, letters[i])} />
                <span>{option[0]}{option.slice(1).map((line, j) => <span className="xam-dm-line" key={j}>{line}</span>)}</span>
              </label>
            ))}
          </fieldset>
          {checked && <div className="xam-practice-feedback" role="status">
            <strong>{choice === key ? 'Correct' : 'Incorrect'} · Answer {key}</strong>
            <Paragraphs lines={question.solution} />
          </div>}
          {practice && <AttemptReasons store={store} questionId={question.id} sessionId={run.sessionId} hidden />}
        </section>
      </div>
      <footer className="xam-dm-toolbar">
        <div>
          <button type="button" disabled={!choice || completionError || checked} onClick={() => onChoose(question.id, null)}>Clear response</button>
          <button type="button" aria-pressed={Boolean(flagged)} disabled={completionError} onClick={() => onFlag(question.id)}>{flagged ? 'Marked for review' : 'Mark for review'}</button>
        </div>
        <div>
          <button type="button" disabled={completionError || run.index === 0} onClick={() => jump(run.index - 1)}>Previous</button>
          {practice && !checked && <>
            <button type="button" disabled={completionError} onClick={() => onSkip(question.id)}>Skip</button>
            <button type="button" disabled={completionError || !choice} className="xam-dm-primary" onClick={() => onCheck(question.id)}>Check answer</button>
          </>}
          <button type="button" disabled={completionError || run.index === questions.length - 1 || (practice && !checked && !run.skips?.[question.id] && !flagged)} onClick={() => jump(run.index + 1)}>Next</button>
        </div>
      </footer>
      {pendingReason && <ReasonDialog pending={pendingReason} onCancel={onReasonCancel} onSave={onReasonSave} />}
      <dialog className="xam-dm-confirm" ref={confirm} aria-labelledby="xam-dm-submit-title">
        <h2 id="xam-dm-submit-title">Submit this session?</h2>
        <p>{remaining ? remaining + (remaining === 1 ? ' question is' : ' questions are') + (practice ? ' unchecked or unanswered.' : ' unanswered.') : 'All questions have an answer.'}</p>
        <button type="button" onClick={() => confirm.current.close()}>Keep practising</button>
        <button type="button" className="xam-dm-primary" onClick={() => { confirm.current.close(); onSubmit() }}>Submit session</button>
      </dialog>
    </section>,
    document.body,
  )
}

export function XatReview(props) {
  const questions = questionList(props.session.ids)
  return <ReviewWorkspace {...props} questions={questions} renderContent={(lines, verse) => <Paragraphs lines={lines} verse={verse} />}
    label={props.session.label ?? sessionLabel(questions)} />
}

export default function XatPractice({ saved, update, store, storageError, revisionPlan, onClearRevision, onRevision }) {
  const [section, setSection] = useState('VALR')
  const [yearsBySection, setYearsBySection] = useState({})
  const [category, setCategory] = useState('')
  const years = Object.keys(papers[section]).map(Number).sort((a, b) => b - a)
  const selectedYears = yearsBySection[section] ?? [years[0]]
  const visibleYears = years.filter((year) => selectedYears.includes(year))
  const visiblePapers = visibleYears.map((year) => ({ year, paper: papers[section][year] }))
  const categories = [...new Set(visiblePapers.flatMap(({ paper }) => paper.map((set) => set.category)).filter(Boolean))].sort()
  const activeCategory = categories.includes(category) ? category : ''
  const columns = visiblePapers.map(({ year, paper }) => ({
    year,
    paper,
    items: paper.filter((set) => !activeCategory || set.category === activeCategory),
  }))
  const [selected, setSelected] = useState([])
  const [timerPreference, setTimerPreference] = useState('default')
  const [bridge, setBridge] = useState(null)
  const [runToken, setRunToken] = useState(null)
  const active = Boolean(runToken && saved?.runToken === runToken)
  const [now, setNow] = useState(0)
  const [review, setReview] = useState(() => store.exams.find(exam => exam.sessionId === store.pendingAnalysisId) ?? null)
  const [showCompletion, setShowCompletion] = useState(false)
  const [completionError, setCompletionError] = useState(false)
  const [pendingReason, setPendingReason] = useState(null)
  const reasonPause = useRef(null)
  const analysisReady = useCallback(() => setShowCompletion(false), [])
  useEffect(() => {
    if (!review || showCompletion || store.pendingAnalysisId !== review.sessionId) return
    update(data => data.pendingAnalysisId === review.sessionId ? { ...data, pendingAnalysisId: null } : data)
  }, [review, showCompletion, store.pendingAnalysisId, update])

  const showingSetup = !active && !review && !revisionPlan
  const attemptIndex = useMemo(() => showingSetup ? buildAttemptIndex(store.exams, store.reviews) : null,
    [showingSetup, store.exams, store.reviews])
  const ownsFullscreen = useRef(false)
  const completionAt = useRef(null)
  const finishing = useRef(false)
  const questions = saved ? questionList(saved.ids) : []
  const seconds = active ? elapsedAt(saved, completionAt.current ?? reasonPause.current ?? now) : saved?.elapsed ?? 0

  const leaveFullscreen = useCallback(() => {
    if (ownsFullscreen.current && document.fullscreenElement === document.documentElement) {
      document.exitFullscreen().catch(() => {})
    }
    ownsFullscreen.current = false
  }, [])

  function prepareTest(ids, type) {
    const questions = questionList(ids)
    if (saved || !questions.length) return
    const minutes = timerPreference === 'default'
      ? defaultTestMinutes(type, questions[0].set.section ?? 'DM')
      : Number(timerPreference)
    const label = type === 'revision' ? revisionPlan.label : type === 'full-paper'
      ? 'XAT ' + questions[0].set.year + ' · ' + sessionLabel(questions)
      : sessionLabel(questions) + ' practice'
    setBridge({ ids, type, questions, minutes, label, attemptMode: revisionPlan?.attemptMode })
  }

  function enter(plan = null, minutes = 0, attemptMode = 'mock') {
    const now = Date.now()
    const token = crypto.randomUUID()
    const changed = update((data) => {
      if (plan ? data.draft : !data.draft || data.draft.sessionId !== saved?.sessionId) return data
      const shuffled = plan && shuffledTest(plan.ids, data.recentTestOrders)
      const ids = shuffled ? shuffled.order : data.draft.ids
      const list = questionList(ids)
      const metadata = Object.fromEntries(list.map(({ id, number, set, answer }) => [id, {
        setId: set.id, number, year: set.year, section: set.section ?? 'DM',
        category: set.category ?? null, answer,
      }]))
      const draft = plan ? { ...createDraft(ids, metadata, plan.type, minutes * 60, now), attemptMode, checked: {}, skips: {} } : {
        ...data.draft, questions: data.draft.questions ?? metadata,
      }
      if (!list[draft.index]) return data
      const source = plan?.type === 'revision' ? { revisionSource: plan.label } : {}
      return {
        ...data,
        ...(shuffled ? { recentTestOrders: shuffled.recent } : {}),
        draft: openVisit({ ...draft, ...source, runToken: token }, draft.index, list[draft.index].id, now),
      }
    })
    if (!changed) return false
    completionAt.current = null
    finishing.current = false
    setCompletionError(false)
    if (plan) setBridge(null)
    if (plan?.type === 'revision') onClearRevision()
    setNow(now)
    setRunToken(token)
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().then(() => { ownsFullscreen.current = true }).catch(() => {})
    }
    return true
  }

  function updateActive(change, options) {
    return update((data) => {
      if (data.draft?.runToken !== runToken) return data
      return change(data)
    }, options)
  }

  function changeDraft(change, options) {
    return updateActive((data) => ({ ...data, draft: change(data.draft) }), options)
  }

  function requestReason(action, questionId) {
    if (completionError || reasonPause.current !== null || saved.attemptMode !== 'practice') return
    const at = Date.now()
    reasonPause.current = at
    changeDraft(draft => recordTime(draft, at))
    setNow(at)
    setPendingReason({action, questionId})
  }

  function cancelReason() {
    const at = Date.now()
    changeDraft(draft => ({ ...draft, visitClockAt: at }))
    reasonPause.current = null
    setNow(at)
    setPendingReason(null)
  }

  function saveReason(text) {
    if (!pendingReason || !text.trim() || reasonPause.current === null) return false
    const at = Date.now(), { action, questionId } = pendingReason
    const question = questions.find(item => item.id === questionId)
    if (!question) return false
    const success = updateActive(data => {
      let draft = { ...data.draft, visitClockAt: at }
      if (questionId !== questions[draft.index]?.id) return data
      const entry = { id: crypto.randomUUID(), sessionId: draft.sessionId, questionId, ref: question.set.id + '#' + question.number, action, text, at, seconds: draft.times[questionId] ?? 0 }
      if (action === 'flag') draft = recordFlag(draft, questionId, at)
      else {
        draft = recordResponse(draft, questionId, null, at)
        draft = { ...draft, skips: { ...draft.skips, [questionId]: true } }
        if (draft.index < questions.length - 1) draft = openVisit(draft, draft.index + 1, questions[draft.index + 1].id, at)
      }
      return { ...data, draft, reasons: [...(data.reasons ?? []), entry] }
    }, { requirePersistence: true })
    if (!success) return false
    reasonPause.current = null
    setNow(at)
    setPendingReason(null)
    return true
  }

  function jump(index) {
    if (completionError || reasonPause.current !== null || index === saved.index) return
    const now = Date.now()
    changeDraft((draft) => openVisit(recordTime(draft, now), index, questions[index].id, now))
    setNow(now)
  }

  function discard() {
    update((data) => data.draft?.sessionId === saved.sessionId ? { ...data, draft: null } : data)
  }

  function exit() {
    changeDraft((draft) => ({ ...recordTime(draft, Date.now()), runToken: null }))
    setRunToken(null)
    leaveFullscreen()
  }

  function finish(expired = false) {
    if (finishing.current || reasonPause.current !== null) return
    finishing.current = true
    const submittedAt = completionAt.current ?? Date.now()
    completionAt.current = submittedAt
    let completed
    const savedCompletion = updateActive((data) => {
      const now = submittedAt
      const { runToken: _token, visitClockAt: _clock, index: _index, ...final } = recordTime(data.draft, now)
      if (final.attemptMode === 'practice') {
        final.answers = Object.fromEntries(Object.entries(final.answers).filter(([id]) => final.checked?.[id]))
        final.firstAnswers = Object.fromEntries(Object.entries(final.firstAnswers ?? {}).filter(([id]) => final.checked?.[id]))
      }
      const scoredQuestions = questions.map((question) => ({
        ...question, answer: final.questions[question.id]?.answer ?? question.answer,
      }))
      completed = {
        ...final, attemptType: 'session', label: sessionLabel(questions), timing: sessionTiming(questions, final),
        marking: practiceMarking,
        expired: expired || Boolean(final.limit && final.elapsed >= final.limit),
        completedAt: new Date(now).toISOString(), ...scoreQuestions(scoredQuestions, final.answers),
      }
      if (data.exams.some(exam => exam.sessionId === completed.sessionId)) return data
      return { ...data, draft: null, pendingAnalysisId: completed.sessionId, exams: [completed, ...data.exams] }
    }, { requirePersistence: true })
    if (!savedCompletion || !completed) {
      finishing.current = false
      setCompletionError(true)
      return
    }
    setCompletionError(false)
    setRunToken(null)
    setReview(completed)
    setShowCompletion(true)
    leaveFullscreen()
  }

  useEffect(() => {
    if (!active || completionError) return
    const timer = window.setInterval(() => { if (reasonPause.current === null) setNow(Date.now()) }, 250)
    function checkpoint() {
      update((data) => data.draft?.runToken === runToken
        ? { ...data, draft: recordTime(data.draft, reasonPause.current ?? Date.now()) }
        : data)
    }
    const autosave = window.setInterval(checkpoint, 5000)
    window.addEventListener('pagehide', checkpoint)
    return () => {
      window.clearInterval(timer)
      window.clearInterval(autosave)
      window.removeEventListener('pagehide', checkpoint)
    }
  }, [active, runToken, update, completionError])

  useEffect(() => {
    if (!active) leaveFullscreen()
  }, [active, leaveFullscreen])

  useEffect(() => {
    if (active && !completionError && saved.limit && seconds >= saved.limit) finish(true)
    // Read the current run and responses when time expires.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, saved?.limit, seconds, completionError])

  if (active) return <Exam run={saved} questions={questions} seconds={seconds} storageError={storageError} completionError={completionError}
    store={store} pendingReason={pendingReason} onReasonCancel={cancelReason} onReasonSave={saveReason}
    onChoose={(id, value) => changeDraft((draft) => draft.checked?.[id] ? draft : recordResponse(draft, id, value, Date.now()))}
    onCheck={id => changeDraft(draft => draft.answers[id] ? { ...recordTime(draft, Date.now()), checked: { ...draft.checked, [id]: Date.now() } } : draft)}
    onSkip={id => requestReason('skip', id)}
    onFlag={(id) => saved.attemptMode === 'practice' && !saved.flags[id] ? requestReason('flag',id) : changeDraft((draft) => recordFlag(draft, id, Date.now()))}
    onJump={jump} onExit={exit} onSubmit={() => finish()} />

  if (showCompletion) return <AnalysisTransition onReady={analysisReady} />

  if (review) return <XatReview initialAnalysis session={review} store={store} update={update} onRevision={onRevision} onBack={() => setReview(null)} />

  function toggle(id) {
    setSelected((ids) => ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id])
  }

  function changeSection(value) {
    if (value === section) return
    setSection(value)
    setCategory('')
    setSelected([])
  }

  function changeYears(nextYears) {
    setYearsBySection((previous) => ({ ...previous, [section]: nextYears }))
    setSelected((ids) => ids.filter((id) => nextYears.includes(sets[id].year)))
    if (activeCategory && !nextYears.some((year) => papers[section][year].some((set) => set.category === activeCategory))) {
      setCategory('')
    }
  }

  function toggleYear(year) {
    changeYears(selectedYears.includes(year)
      ? selectedYears.filter((value) => value !== year)
      : [...selectedYears, year])
  }

  function changeCategory(value) {
    setCategory(value)
    setSelected((ids) => ids.filter((id) => !value || sets[id].category === value))
  }

  const selectedQuestions = selected.reduce((total, id) => total + sets[id].questions.length, 0)

  return (
    <section className="xam-panel" aria-labelledby="xam-dm-title">
      <div className="xam-heading">
        <div><h2 id="xam-dm-title">{revisionPlan ? 'Revision test' : 'XAT previous-year questions'}</h2>
          <p>{revisionPlan ? revisionPlan.label : 'Choose a full paper or build a practice session across years.'}</p></div>
      </div>
      {saved && <div className="xam-dm-draft">
        <strong>Session in progress · {Object.keys(saved.answers).length} answered</strong>
        <button type="button" onClick={() => enter()}>Resume session</button>
        <button type="button" onClick={discard}>Discard session</button>
      </div>}
      <div className="xam-dm-settings">
        {!revisionPlan && <div className="xam-xat-sections" role="group" aria-label="XAT section">
          {Object.entries(sections).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={section === value} onClick={() => changeSection(value)}>{label}</button>
          ))}
        </div>}
        <label>Timer <select value={timerPreference} onChange={(event) => setTimerPreference(event.target.value)}>
          <option value="default">Use test default</option>
          <option value="0">Count up</option>
          {timerPresets.map((value) => <option key={value} value={value}>{value} minutes</option>)}
        </select></label>
        {!revisionPlan && section === 'VALR' && <label>Question type <select value={activeCategory} onChange={(event) => changeCategory(event.target.value)}>
          <option value="">All types</option>
          {categories.map((type) => <option key={type}>{type}</option>)}
        </select></label>}
      </div>
      {revisionPlan && <div className="xam-dm-draft" aria-label="Prepared revision test">
        <strong>{revisionPlan.ids.length} {revisionPlan.ids.length === 1 ? 'question' : 'questions'}</strong>
        <button type="button" disabled={Boolean(saved)} onClick={() => prepareTest(revisionPlan.ids, 'revision')}>Start revision test</button>
        <button type="button" onClick={onClearRevision}>Clear revision selection</button>
      </div>}
      {!revisionPlan && <>
      <div className="xam-xat-years" role="group" aria-label="Select years">
        <span>Select years</span>
        {years.map((year) => (
          <button key={year} type="button" aria-pressed={selectedYears.includes(year)} onClick={() => toggleYear(year)}>{year}</button>
        ))}
        <button type="button" disabled={selectedYears.length === years.length} onClick={() => changeYears(years)}>Select all years</button>
        <button type="button" disabled={!selectedYears.length} onClick={() => changeYears([])}>Clear years</button>
      </div>
      <div className="xam-xat-selection">
        <span role="status">{selected.length} {selected.length === 1 ? 'item' : 'items'} selected · {selectedQuestions} {selectedQuestions === 1 ? 'question' : 'questions'}</span>
        {selected.length > 0 && <button type="button" className="xam-xat-clear" onClick={() => setSelected([])}>Clear selection</button>}
        <button type="button" className="xam-xat-start" disabled={Boolean(saved) || !selected.length} onClick={() => prepareTest(selected, 'custom')}>Start selected test</button>
      </div>
      {!columns.length && <p className="xam-empty">Select at least one year to see its questions.</p>}
      <div className="xam-xat-columns" data-multiple={columns.length > 1} role="region" aria-label="Practice questions by year" tabIndex={columns.length > 1 ? 0 : undefined}>
        {columns.map(({ year: columnYear, paper, items }) => (
          <section className="xam-xat-year" key={columnYear} aria-labelledby={'xam-xat-year-' + columnYear}>
            <div className="xam-xat-year-heading">
              <h3 id={'xam-xat-year-' + columnYear}>{columnYear}</h3>
              <button type="button" disabled={Boolean(saved)} onClick={() => prepareTest(paper.map(({ id }) => id), 'full-paper')}>Start full {columnYear} paper</button>
            </div>
            {items.length ? (
              <ul className="xam-dm-sets">
                {items.map((set) => {
                  const first = set.questions[0].number
                  const last = set.questions.at(-1).number
                  const exposure = set.questions.map(({ number }) => describeExposure(attemptIndex.get(set.id + '-' + number)))
                  const seen = exposure.filter((status) => status !== 'Never attempted').length
                  return (
                    <li key={set.id} className="xam-xat-set">
                      <label><input type="checkbox" checked={selected.includes(set.id)} onChange={() => toggle(set.id)} />
                        <span><strong>{columnYear} · {set.title}</strong><span className="xam-dm-line">{set.category ? set.category + ' · ' : ''}{first === last ? 'Q' + first : 'Q' + first + '–' + last + ' · ' + set.questions.length + ' questions'}</span><span className="xam-dm-line">{first === last ? exposure[0] : seen + '/' + set.questions.length + ' in history'}</span></span>
                      </label>
                      <div className="xam-xat-set-actions">
                        {first !== last && <details>
                          <summary>Choose a question</summary>
                          {set.questions.map(({ number }, i) => <button key={number} type="button" disabled={Boolean(saved)} onClick={() => prepareTest([set.id + '#' + number], 'single-question')}>Practise Q{number} · {exposure[i]}</button>)}
                        </details>}
                        <button type="button" disabled={Boolean(saved)} onClick={() => prepareTest([set.id], 'single-set')}>Practise</button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : <p>No questions of this type.</p>}
          </section>
        ))}
      </div>
      </>}
      {bridge && <TestBridge plan={bridge} onCancel={() => setBridge(null)}
        onStart={(minutes, attemptMode) => enter(bridge, minutes, attemptMode)} />}
    </section>
  )
}
