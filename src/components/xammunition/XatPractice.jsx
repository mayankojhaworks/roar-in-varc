import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocalStorage } from '../../hooks/useLocalStorage'
const sections = { VALR: 'VALR', DM: 'Decision Making' }
const papers = { DM: {}, VALR: {} }
function addPapers(section, files) {
  for (const paper of Object.values(files)) papers[section][paper[0].year] = paper
}
addPapers('DM', import.meta.glob('./dm/*.json', { eager: true, import: 'default' }))
addPapers('VALR', import.meta.glob('./valr/*.json', { eager: true, import: 'default' }))
const sets = Object.fromEntries(Object.values(papers).flatMap((years) => Object.values(years).flat().map((set) => [set.id, set])))
const letters = 'ABCDE'

function clock(seconds) {
  const value = Math.max(0, Math.floor(seconds))
  return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0')
}

function questionList(ids) {
  return ids.flatMap((reference) => {
    const [id, number] = reference.split('#')
    const set = sets[id]
    const selected = number ? set.questions.filter((question) => question.number === Number(number)) : set.questions
    return selected.map((question) => ({ ...question, id: id + '-' + question.number, set }))
  })
}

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
  return { correct, wrong, skipped: questions.length - correct - wrong, score: correct - 0.25 * wrong }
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

function Exam({ run, questions, seconds, onChoose, onJump, onFlag, onExit, onSubmit }) {
  const confirm = useRef(null)
  const content = useRef(null)
  const stem = useRef(null)
  const palette = useRef(null)
  const navigation = useRef(null)
  const question = questions[run.index]
  const choice = run.answers[question.id]
  const flagged = run.flags[question.id]
  const remaining = questions.length - Object.keys(run.answers).length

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
    <section className="xam-dm-exam" aria-label={sessionLabel(questions) + ' session'}>
      <header className="xam-dm-toolbar">
        <span>{run.limit ? 'Time left' : 'Elapsed'} · {clock(run.limit ? Math.ceil(run.limit - seconds) : seconds)}</span>
        <div>
          <button type="button" onClick={onExit}>Save &amp; exit</button>
          <button type="button" className="xam-dm-primary" onClick={() => confirm.current.showModal()}>Submit session</button>
        </div>
      </header>
      <nav className="xam-dm-palette" aria-label="Question navigation" ref={palette}>
        {questions.map((item, i) => (
          <button type="button" key={item.id} aria-current={i === run.index ? 'true' : undefined}
            className={run.flags[item.id] ? 'xam-dm-flagged' : ''}
            data-answered={Boolean(run.answers[item.id])}
            aria-label={'Question ' + (i + 1) + (run.answers[item.id] ? ', answered' : ', unanswered') + (run.flags[item.id] ? ', flagged' : '')}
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
                <input type="radio" name="xam-dm-answer" checked={choice === letters[i]} onChange={() => onChoose(question.id, letters[i])} />
                <span>{letters[i]}. {option[0]}{option.slice(1).map((line, j) => <span className="xam-dm-line" key={j}>{line}</span>)}</span>
              </label>
            ))}
          </fieldset>
        </section>
      </div>
      <footer className="xam-dm-toolbar">
        <div>
          <button type="button" disabled={!choice} onClick={() => onChoose(question.id, null)}>Clear response</button>
          <button type="button" aria-pressed={Boolean(flagged)} onClick={() => onFlag(question.id)}>{flagged ? 'Marked for review' : 'Mark for review'}</button>
        </div>
        <div>
          <button type="button" disabled={run.index === 0} onClick={() => jump(run.index - 1)}>Previous</button>
          <button type="button" disabled={run.index === questions.length - 1} onClick={() => jump(run.index + 1)}>Next</button>
        </div>
      </footer>
      <dialog className="xam-dm-confirm" ref={confirm} aria-labelledby="xam-dm-submit-title">
        <h2 id="xam-dm-submit-title">Submit this session?</h2>
        <p>{remaining ? remaining + (remaining === 1 ? ' question is' : ' questions are') + ' unanswered.' : 'All questions have an answer.'}</p>
        <button type="button" onClick={() => confirm.current.close()}>Keep practising</button>
        <button type="button" className="xam-dm-primary" onClick={onSubmit}>Submit session</button>
      </dialog>
    </section>,
    document.body,
  )
}

export function XatReview({ session, onBack }) {
  const questions = questionList(session.ids)
  const [index, setIndex] = useState(0)
  const question = questions[index]
  const { correct, wrong, skipped, score } = scoreQuestions(questions, session.answers)
  return (
    <section className="xam-panel xam-dm-review">
      <div className="xam-heading">
        <div><h2>{sessionLabel(questions)} results</h2><p>{session.expired ? 'Time limit reached' : 'Session complete'} · {clock(session.elapsed)} elapsed</p></div>
        <button type="button" onClick={onBack}>Back</button>
      </div>
      <dl className="xam-metrics">
        <div><dt>Score</dt><dd>{score} / {questions.length}</dd></div>
        <div><dt>Correct</dt><dd>{correct}</dd></div>
        <div><dt>Wrong</dt><dd>{wrong}</dd></div>
        <div><dt>Unanswered</dt><dd>{skipped}</dd></div>
      </dl>
      <p className="xam-meta">Practice marking gives +1 for a correct answer and −0.25 for a wrong answer.</p>
      <div className="xam-dm-review-nav">
        <label>Review question <select value={index} onChange={(event) => setIndex(Number(event.target.value))}>
          {questions.map((item, i) => <option value={i} key={item.id}>{i + 1} · {item.set.year} Q{item.number}</option>)}
        </select></label>
      </div>
      {question.set.passage.length > 0 && <details key={question.set.id}>
        <summary>{question.set.section === 'VALR' ? 'Read passage' : 'Read caselet'}</summary>
        <Paragraphs lines={question.set.passage} verse={question.set.category === 'Poetry'} />
      </details>}
      <div className="xam-dm-review-body"><Paragraphs lines={question.body} /></div>
      <ol type="A" className="xam-dm-review-options">
        {question.options.map((option, i) => (
          <li key={letters[i]} data-review={letters[i] === question.answer ? 'correct' : letters[i] === session.answers[question.id] ? 'wrong' : undefined}>
            <Paragraphs lines={option} />
          </li>
        ))}
      </ol>
      <p className="xam-dm-answer"><strong>Correct answer {question.answer}</strong> · Your answer {session.answers[question.id] ?? '—'} · Time {clock(session.times?.[question.id] ?? 0)}</p>
      <div className="xam-dm-review-body"><Paragraphs lines={question.solution} /></div>
    </section>
  )
}

export default function XatPractice({ onComplete }) {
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
  const [minutes, setMinutes] = useState(0)
  const [saved, setSaved] = useLocalStorage('roar-xammunition-dm-draft-v1', null)
  const [active, setActive] = useState(false)
  const [now, setNow] = useState(0)
  const [review, setReview] = useState(null)
  const segmentStart = useRef(0)
  const ownsFullscreen = useRef(false)
  const questions = saved ? questionList(saved.ids) : []
  const seconds = saved ? saved.elapsed + (active ? Math.max(0, now - segmentStart.current) / 1000 : 0) : 0

  function leaveFullscreen() {
    if (ownsFullscreen.current && document.fullscreenElement === document.documentElement) {
      document.exitFullscreen().catch(() => {})
    }
    ownsFullscreen.current = false
  }

  function enter() {
    const start = Date.now()
    segmentStart.current = start
    setNow(start)
    setActive(true)
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().then(() => { ownsFullscreen.current = true }).catch(() => {})
    }
  }

  function start(ids) {
    setSaved({ ids, index: 0, answers: {}, flags: {}, times: {}, elapsed: 0, limit: minutes * 60 })
    enter()
  }

  function account(run, end) {
    const id = questions[run.index].id
    const measured = Math.max(0, end - segmentStart.current) / 1000
    const extra = run.limit ? Math.min(measured, Math.max(0, run.limit - run.elapsed)) : measured
    return { ...run, elapsed: run.elapsed + extra, times: { ...run.times, [id]: (run.times[id] ?? 0) + extra } }
  }

  function jump(index) {
    const current = Date.now()
    const recorded = account(saved, current)
    segmentStart.current = current
    setNow(current)
    setSaved({ ...recorded, index })
  }

  function exit() {
    setSaved(account(saved, Date.now()))
    setActive(false)
    leaveFullscreen()
  }

  function finish(expired = false) {
    const final = account(saved, Date.now())
    const completed = {
      ids: final.ids, answers: final.answers, times: final.times, elapsed: final.elapsed,
      label: sessionLabel(questions), timing: sessionTiming(questions, final),
      expired: expired || Boolean(final.limit && final.elapsed >= final.limit),
      completedAt: new Date().toISOString(), ...scoreQuestions(questions, final.answers),
    }
    setSaved(null)
    setActive(false)
    setReview(completed)
    onComplete(completed)
    leaveFullscreen()
  }

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [active])

  useEffect(() => {
    if (active && saved?.limit && seconds >= saved.limit) finish(true)
    // The current render provides the active question and response state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, saved?.limit, seconds])

  if (active && saved) return <Exam run={saved} questions={questions} seconds={seconds}
    onChoose={(id, value) => setSaved((run) => {
      const answers = { ...run.answers }
      if (value) answers[id] = value
      else delete answers[id]
      return { ...run, answers }
    })}
    onFlag={(id) => setSaved((run) => ({ ...run, flags: { ...run.flags, [id]: !run.flags[id] } }))}
    onJump={jump} onExit={exit} onSubmit={() => finish()} />

  if (review) return <XatReview session={review} onBack={() => setReview(null)} />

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
        <div><h2 id="xam-dm-title">XAT previous-year questions</h2><p>Choose a full paper or build a practice session across years.</p></div>
      </div>
      {saved && <div className="xam-dm-draft">
        <strong>Session in progress · {Object.keys(saved.answers).length} answered</strong>
        <button type="button" onClick={enter}>Resume session</button>
        <button type="button" onClick={() => setSaved(null)}>Discard session</button>
      </div>}
      <div className="xam-dm-settings">
        <div className="xam-xat-sections" role="group" aria-label="XAT section">
          {Object.entries(sections).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={section === value} onClick={() => changeSection(value)}>{label}</button>
          ))}
        </div>
        <label>Timer <select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}>
          <option value="0">Count up</option>
          {[5, 10, 20, 30, 45, 60].map((value) => <option key={value} value={value}>{value} minutes</option>)}
        </select></label>
        {section === 'VALR' && <label>Question type <select value={activeCategory} onChange={(event) => changeCategory(event.target.value)}>
          <option value="">All types</option>
          {categories.map((type) => <option key={type}>{type}</option>)}
        </select></label>}
      </div>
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
        <button type="button" className="xam-xat-start" disabled={Boolean(saved) || !selected.length} onClick={() => start(selected)}>Start selected test</button>
      </div>
      {!columns.length && <p className="xam-empty">Select at least one year to see its questions.</p>}
      <div className="xam-xat-columns" data-multiple={columns.length > 1} role="region" aria-label="Practice questions by year" tabIndex={columns.length > 1 ? 0 : undefined}>
        {columns.map(({ year: columnYear, paper, items }) => (
          <section className="xam-xat-year" key={columnYear} aria-labelledby={'xam-xat-year-' + columnYear}>
            <div className="xam-xat-year-heading">
              <h3 id={'xam-xat-year-' + columnYear}>{columnYear}</h3>
              <button type="button" disabled={Boolean(saved)} onClick={() => start(paper.map(({ id }) => id))}>Start full {columnYear} paper</button>
            </div>
            {items.length ? (
              <ul className="xam-dm-sets">
                {items.map((set) => {
                  const first = set.questions[0].number
                  const last = set.questions.at(-1).number
                  return (
                    <li key={set.id} className="xam-xat-set">
                      <label><input type="checkbox" checked={selected.includes(set.id)} onChange={() => toggle(set.id)} />
                        <span><strong>{columnYear} · {set.title}</strong><span className="xam-dm-line">{set.category ? set.category + ' · ' : ''}{first === last ? 'Q' + first : 'Q' + first + '–' + last + ' · ' + set.questions.length + ' questions'}</span></span>
                      </label>
                      <div className="xam-xat-set-actions">
                        {section === 'VALR' && first !== last && <details>
                          <summary>Choose a question</summary>
                          {set.questions.map(({ number }) => <button key={number} type="button" disabled={Boolean(saved)} onClick={() => start([set.id + '#' + number])}>Practise Q{number}</button>)}
                        </details>}
                        <button type="button" disabled={Boolean(saved)} onClick={() => start([set.id])}>Practise</button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : <p>No questions of this type.</p>}
          </section>
        ))}
      </div>
    </section>
  )
}
