import { useMemo, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { analyticsTypes, buildAnalytics, filterAnalytics, masteryGrid, round } from './analyticsData'
import { formatDay, gmatPracticeTotals } from './practice'
import { RecoveryChart, TimingChart } from './SessionGraphics'
import BenchmarkPanel from './BenchmarkPanel'

const tooltipStyle = { background: 'var(--xam-white)', border: '1px solid var(--xam-line)', color: 'var(--xam-ink)' }

const defaults = { section: 'VALR', type: '', attemptMode: '', year: '', category: '', exposure: '', from: '', to: '' }

function sessionDot(onSession, radius) {
  return ({ cx, cy, payload, stroke }) => {
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || !payload?.entry) return null
    return <circle className="xam-session-dot" cx={cx} cy={cy} r={radius} fill={stroke}
      role="button" tabIndex={0} aria-label={'Review session ' + payload.label + ' · ' + payload.entry.day}
      onClick={() => onSession(payload.entry.session)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onSession(payload.entry.session)
      }} />
  }
}

function Trend({ entries, score, onSession }) {
  const cohort = new Set(entries.map((entry) => entry.type + ':' + entry.exposure + ':' + entry.attemptMode))
  const comparable = cohort.size <= 1
  const raw = comparable && entries.every((entry) => entry.full && entry.complete && entry.maximum === entries[0]?.maximum)
  const valueOf = (entry) => raw ? entry.score : entry.percent
  const data = entries.slice(-30).map((entry, index, recent) => {
    const window = recent.slice(Math.max(0, index - 4), index + 1)
    return {
      entry, label: String(entries.length - recent.length + index + 1),
      value: round(valueOf(entry)),
      average: comparable && index >= 2 ? round(window.reduce((sum, item) => sum + valueOf(item), 0) / window.length) : null,
      accuracy: round(entry.accuracy), attemptRate: round(entry.attemptRate),
    }
  })
  const unit = raw ? ' marks' : '%'
  return <section className="xam-chart-card" aria-label={score ? 'Score progression' : 'Accuracy and attempt rate'}>
    <h3>{score ? 'Score progression' : 'Accuracy and attempt rate'}</h3>
    <p>{score
      ? (raw ? 'Net marks on comparable complete sections.' : 'Net marks as a share of the available marks. Custom question mixes may differ in difficulty.')
      : 'Accuracy uses answered questions. Attempt rate uses all selected questions.'}
      {!comparable && ' Mixed practice and exposure types are shown as separate points.'}
      {entries.length > data.length && ' Showing the latest 30 matching sessions.'}
    </p>
    <div className="xam-chart-plot">
      <ResponsiveContainer width="100%" height={232}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--xam-line)" />
          <XAxis dataKey="label" stroke="var(--xam-muted)" tick={{ fontSize: 11 }} label={{ value: 'Session', position: 'insideBottom', offset: -3, fill: 'var(--xam-muted)' }} height={34} />
          <YAxis stroke="var(--xam-muted)" tick={{ fontSize: 11 }} width={43}
            domain={score ? [min => Math.min(0, Math.floor(min / 10) * 10), raw ? entries[0].maximum : 100] : [0, 100]}
            tickFormatter={score && raw ? undefined : (value) => value + '%'} />
          <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [value + (score ? unit : '%'), name]}
            labelFormatter={(label) => {
              const entry = data.find((row) => row.label === label)?.entry
              return entry ? entry.day + ' · ' + analyticsTypes[entry.type] + ' · ' + entry.rows.length + ' questions' : label
            }} />
          <Legend />
          {score ? <>
            <Line dataKey="value" name={raw ? 'Net marks' : 'Net score %'} stroke="var(--xam-chart-primary)" strokeWidth={comparable ? 2.5 : 0} dot={sessionDot(onSession, 4)} activeDot={sessionDot(onSession, 6)} isAnimationActive={false} />
            {comparable && data.length >= 3 && <Line dataKey="average" name="Rolling average (up to 5)" stroke="var(--xam-chart-secondary)" strokeDasharray="5 4" strokeWidth={2} dot={false} isAnimationActive={false} />}
          </> : <>
            <Line dataKey="accuracy" name="Accuracy" stroke="var(--xam-chart-primary)" strokeWidth={comparable ? 2.5 : 0} dot={sessionDot(onSession, 4)} activeDot={sessionDot(onSession, 6)} isAnimationActive={false} />
            <Line dataKey="attemptRate" name="Attempt rate" stroke="var(--xam-chart-secondary)" strokeWidth={comparable ? 2.5 : 0} dot={sessionDot(onSession, 4)} activeDot={sessionDot(onSession, 6)} isAnimationActive={false} />
          </>}
        </LineChart>
      </ResponsiveContainer>
    </div>
    {score && <details>
      <summary>Session values and review links</summary>
      <div className="xam-review-table" tabIndex={0} role="region" aria-label="Session analytics data">
        <table><thead><tr><th scope="col">Session date (IST)</th><th scope="col">Net marks</th><th scope="col">Accuracy</th><th scope="col">Attempt rate</th></tr></thead>
          <tbody>{data.map(({ entry, accuracy, attemptRate }) => <tr key={entry.session.sessionId}>
            <th scope="row"><button type="button" onClick={() => onSession(entry.session)}>{entry.day} · {analyticsTypes[entry.type]}</button></th>
            <td>{round(entry.score)} / {entry.maximum}</td><td>{accuracy === null ? '—' : accuracy + '%'}</td><td>{attemptRate}%</td>
          </tr>)}</tbody></table>
      </div>
    </details>}
  </section>
}

function Mastery({ entries, onRevision }) {
  const { weeks, categories } = masteryGrid(entries)
  return <section className="xam-chart-card" aria-label="Question-type mastery">
    <h3>Question-type mastery</h3>
    <p>Correct / answered for the latest eight recorded weeks, starting Monday (IST). Grey cells have fewer than three answers.</p>
    <div className="xam-review-table xam-mastery-table" tabIndex={0} role="region" aria-label="Weekly mastery heatmap">
      <table><thead><tr><th scope="col">Question type</th>
        {weeks.map((week) => <th key={week} scope="col">{formatDay(week)}</th>)}
      </tr></thead>
        <tbody>{categories.map(([category, cells]) => <tr key={category}>
          <th scope="row">{category}</th>
          {weeks.map((week) => {
            const cell = cells.get(week)
            const rate = cell?.answered >= 3 ? Math.round(cell.correct / cell.answered * 100) : null
            const tone = rate === null ? 'sparse' : rate >= 80 ? 'high' : rate >= 60 ? 'mid' : 'low'
            return <td key={week}>
              {cell ? <button type="button" className="xam-mastery-cell" data-tone={tone}
                aria-label={category + ', week of ' + formatDay(week) + ': ' + cell.correct + '/' + cell.answered + ' correct' +
                  (rate === null ? ', limited data' : ', ' + rate + '%') + '. Practise these questions'}
                onClick={() => onRevision({ label: category + ' · ' + formatDay(week), refs: [...cell.refs] })}>
                {rate === null ? '—' : rate + '%'}<span>{cell.correct}/{cell.answered}</span>
              </button> : <span aria-label="No data">—</span>}
            </td>
          })}
        </tr>)}</tbody></table>
    </div>
  </section>
}

export default function PerformanceAnalytics({ store, onReview, onRevision }) {
  const all = useMemo(() => buildAnalytics(store.exams, store.reviews), [store.exams, store.reviews])
  const [filters, setFilters] = useState(defaults)
  const [selected, setSelected] = useState('')
  const sectionRows = all.flatMap(({ rows }) => rows.filter((row) => row.section === filters.section))
  const years = [...new Set(sectionRows.map((row) => row.year))].sort((a, b) => b - a)
  const categories = [...new Set(sectionRows.map((row) => row.category))].sort()
  const entries = useMemo(() => filterAnalytics(all, filters), [all, filters])
  const current = entries.find(({ session }) => session.sessionId === selected) ?? entries.at(-1)
  function change(key, value) {
    setFilters((previous) => key === 'section' ? { ...previous, section: value, category: '', year: '' } : { ...previous, [key]: value })
  }
  const gmat = gmatPracticeTotals(store.cr ?? {}, store.rc ?? {})
  return <section className="xam-panel xam-analytics" aria-label="Performance Analytics">
    <h2>Performance Analytics</h2>
    <section className="xam-gmat-analytics" aria-label="Daily GMAT Club performance">
      <h3>GMAT Club practice</h3>
      <div><article><strong>RC</strong><p>{gmat.passages} passages logged · {gmat.rcAccuracy} accuracy</p></article>
        <article><strong>CR</strong><p>{gmat.correct} correct · {gmat.wrong} wrong · {gmat.skipped} skipped · {gmat.crAccuracy} accuracy</p></article></div>
    </section>
    <div className="xam-review-controls xam-xat-sections" role="group" aria-label="Analytics section">
      {[['VALR', 'VALR'], ['DM', 'Decision Making']].map(([key, name]) => <button key={key} type="button"
        aria-pressed={filters.section === key} onClick={() => change('section', key)}>{name}</button>)}
    </div>
    <div className="xam-history-filters" role="group" aria-label="Analytics filters">
      <label>Paper year <select aria-label="Paper year" value={filters.year} onChange={(event) => change('year', event.target.value)}>
        <option value="">All years</option>{years.map((year) => <option key={year}>{year}</option>)}
      </select></label>
      <label>Question type <select aria-label="Question type" value={filters.category} onChange={(event) => change('category', event.target.value)}>
        <option value="">All types</option>{categories.map((category) => <option key={category}>{category}</option>)}
      </select></label>
      <label>Attempt mode <select aria-label="Attempt mode" value={filters.attemptMode} onChange={event => change('attemptMode',event.target.value)}><option value="">All modes</option><option value="practice">Practice Mode</option><option value="mock">Mock Mode</option></select></label>
      <label>Session type <select aria-label="Session type" value={filters.type} onChange={(event) => change('type', event.target.value)}>
        <option value="">All sessions</option>
        {Object.entries(analyticsTypes).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
      <label>Exposure <select aria-label="Exposure" value={filters.exposure} onChange={(event) => change('exposure', event.target.value)}>
        <option value="">All questions</option><option value="first">First recorded exposure</option><option value="repeat">Previously seen</option>
      </select></label>
      <label>From <input type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => change('from', event.target.value)} /></label>
      <label>To <input type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => change('to', event.target.value)} /></label>
      <button type="button" onClick={() => setFilters({ ...defaults, section: filters.section })}>Clear analytics filters</button>
    </div>
    <p role="status">{entries.length} matching {entries.length === 1 ? 'session' : 'sessions'}</p>
    <BenchmarkPanel section={filters.section} entries={entries} filterYear={filters.year} />
    {entries.length ? <div className="xam-analytics-grid">
      <Trend entries={entries} score onSession={onReview} />
      <Trend entries={entries} onSession={onReview} />
      <div className="xam-analytics-wide">
        <label className="xam-timing-session">Timing session <select aria-label="Timing session" value={current.session.sessionId}
          onChange={(event) => setSelected(event.target.value)}>
          {entries.slice().reverse().map(({ session, day, type }, index) => <option key={session.sessionId} value={session.sessionId}>
            {day} · {analyticsTypes[type]} · #{entries.length - index}
          </option>)}
        </select></label>
        <TimingChart key={current.session.sessionId} entry={current} onQuestion={(id) => onReview(current.session, id)} />
      </div>
      <RecoveryChart entries={entries} onSession={onReview} />
      <Mastery entries={entries} onRevision={onRevision} />
    </div> : <p className="xam-empty">{all.length ? 'No sessions match these filters.' : 'Complete an XAT practice session to see your performance here.'}</p>}
  </section>
}

