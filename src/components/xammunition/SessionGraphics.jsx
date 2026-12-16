import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { round, timingBars } from './analyticsData'
import { clock, outcomes } from './reviewData'

const chartInk = 'var(--xam-muted)'
const grid = 'var(--xam-line)'
const tooltipStyle = { background: 'var(--xam-white)', border: '1px solid var(--xam-line)', color: 'var(--xam-ink)' }
const colors = {
  correct: 'var(--xam-chart-good)', wrong: 'var(--xam-chart-bad)', skipped: 'var(--xam-chart-skip)',
}

export function TimingChart({ entry, onQuestion }) {
  const [groupSets, setGroupSets] = useState(false)
  const rows = timingBars(entry.rows, groupSets)
  const recorded = rows.some((row) => Number.isFinite(row.seconds))
  return <section className="xam-chart-card" aria-label="Time spent">
    <div className="xam-heading">
      <h3>Time spent</h3>
      <div className="xam-xat-sections" role="group" aria-label="Timing granularity">
        <button type="button" aria-pressed={!groupSets} onClick={() => setGroupSets(false)}>Questions</button>
        <button type="button" aria-pressed={groupSets} onClick={() => setGroupSets(true)}>Passages and caselets</button>
      </div>
    </div>
    {recorded ? <>
      {!groupSets && <p className="xam-chart-legend">
        {Object.entries(outcomes).map(([kind, label]) => <span key={kind}>
          <i style={{ background: colors[kind] }} aria-hidden="true" />{label}
        </span>)}
      </p>}
      <div className="xam-chart-scroll">
        <div className="xam-chart-plot" style={{ minWidth: Math.max(300, rows.length * 26 + 50) }}>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={rows} margin={{ top: 8, right: 10, bottom: 2, left: 0 }}
              onClick={(state) => {
                const item = rows.find(({ label }) => label === state?.activeLabel)
                if (item) onQuestion(item.question)
              }}>
              <CartesianGrid stroke={grid} vertical={false} />
              <XAxis dataKey="label" stroke={chartInk} tick={{ fontSize: 11 }} />
              <YAxis stroke={chartInk} tick={{ fontSize: 11 }} tickFormatter={clock} width={48} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(label) => rows.find((row) => row.label === label)?.name ?? label}
                formatter={(value) => [clock(value), groupSets ? 'Recorded set time' : 'Time spent']} />
              <Bar dataKey="seconds" name="Seconds" isAnimationActive={false} radius={[3, 3, 0, 0]}>
                {rows.map((row) => <Cell key={row.id} fill={colors[row.outcome] ?? 'var(--xam-chart-primary)'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      {groupSets && <p>Set totals include time recorded on the matching questions.</p>}
    </> : <p>No timing was recorded for the selected questions.</p>}
    <details>
      <summary>Timing data and question links</summary>
      <div className="xam-review-table" tabIndex={0} role="region" aria-label="Recorded question timing">
        <table><thead><tr><th scope="col">Question or set</th><th scope="col">Recorded time</th><th scope="col">Status</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}>
            <th scope="row"><button type="button" onClick={() => onQuestion(row.question)}>{row.label} · {row.name}</button></th>
            <td>{clock(row.seconds)}</td>
            <td>{row.outcome ? outcomes[row.outcome] : row.timed + '/' + row.total + ' timed'}</td>
          </tr>)}</tbody></table>
      </div>
    </details>
  </section>
}

export function RecoveryChart({ entries, onSession }) {
  const withReattempts = entries.filter((entry) => entry.covered > 0)
  const data = withReattempts.slice(-20).map((entry, index) => ({
    entry,
    label: withReattempts.length === 1 ? 'Session' : String(withReattempts.length - Math.min(20, withReattempts.length) + index + 1),
    original: round(entry.score),
    withRecovery: round(entry.score + entry.recovered),
  }))
  return <section className="xam-chart-card" aria-label="Original and recoverable score">
    <h3>Original score and recoverable marks</h3>
    {data.length ? <>
      <p>{data.length < entries.length ? data.length + ' sessions shown with eligible reattempt data. ' : ''}Only the first blind reattempt of each wrong or skipped question counts.</p>
      <div className="xam-chart-plot">
        <ResponsiveContainer width="100%" height={218}>
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            onClick={(state) => {
              const row = data.find(({ label }) => label === state?.activeLabel)
              if (row && onSession) onSession(row.entry.session)
            }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <ReferenceLine y={0} stroke={grid} />
            <XAxis dataKey="label" stroke={chartInk} tick={{ fontSize: 11 }} />
            <YAxis stroke={chartInk} tick={{ fontSize: 11 }} width={36}
              domain={[min => Math.min(0, min), max => Math.max(0, max)]} />
            <Tooltip contentStyle={tooltipStyle} labelFormatter={(label) => {
              const row = data.find((item) => item.label === label)?.entry
              return row ? row.day + ' · ' + row.covered + '/' + row.opportunities + ' reattempted · max ' + row.maximum : label
            }} />
            <Legend />
            <Bar dataKey="original" name="Original marks" fill="var(--xam-chart-primary)" isAnimationActive={false} />
            <Bar dataKey="withRecovery" name="Including recovered marks" fill="var(--xam-chart-secondary)" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details open={data.length === 1}>
        <summary>Marks and reattempt coverage</summary>
        <div className="xam-review-table" tabIndex={0} role="region" aria-label="Recoverable marks data">
          <table><thead><tr><th scope="col">Session date (IST)</th><th scope="col">Original</th><th scope="col">Recovered</th><th scope="col">Coverage</th></tr></thead>
            <tbody>{data.map(({ entry, original }) => <tr key={entry.session.sessionId}>
              <th scope="row">{onSession ? <button type="button" onClick={() => onSession(entry.session)}>{entry.day}</button> : entry.day}</th>
              <td>{original} / {entry.maximum}</td><td>+{round(entry.recovered)}</td><td>{entry.covered}/{entry.opportunities}</td>
            </tr>)}</tbody></table>
        </div>
      </details>
    </> : <p>Reattempt an originally wrong or skipped question before revealing its solution to unlock this chart.</p>}
  </section>
}
