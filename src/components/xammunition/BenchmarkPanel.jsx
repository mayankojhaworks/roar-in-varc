import { useState } from 'react'
import { alternate90, benchmarks, markingSource } from './benchmarks'

const years = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018]

export default function BenchmarkPanel({ section, entries, filterYear, sessionOnly = false }) {
  const [selectedYear, setSelectedYear] = useState('')
  const year = Number(filterYear || selectedYear || entries.at(-1)?.year || years[0])
  const published = benchmarks[year]
  const rows = published?.[section]
  const eligible = entries.findLast((entry) => entry.year === year && entry.freshFullPaper && entry.complete)
  if (sessionOnly && !eligible) return null
  return <section className="xam-chart-card xam-benchmarks" aria-label="Section benchmark">
    <div className="xam-heading">
      <h3>Section benchmark · XAT {year}</h3>
      {!sessionOnly && <label>Benchmark year <select value={year} disabled={Boolean(filterYear)} onChange={(event) => setSelectedYear(event.target.value)}>
        {years.map((value) => <option key={value}>{value}</option>)}
      </select></label>}
    </div>
    {rows ? <>
      <p>{section === 'DM' ? 'Decision Making' : 'VALR'} · {published.source.kind}. <a href={published.source.url} target="_blank" rel="noreferrer">{published.source.name}</a></p>
      {eligible ? <p><strong>Comparable practice attempt: {eligible.score} / {eligible.maximum} marks</strong> · {eligible.day}</p>
        : <p>Complete a full section on your first recorded exposure for a side-by-side comparison.</p>}
      <div className="xam-review-table" tabIndex={0} role="region" aria-label="Sectional mark reference points">
        <table><thead><tr><th scope="col">Published percentile</th><th scope="col">Reference marks</th>
          {eligible && <th scope="col">Practice score minus reference</th>}</tr></thead>
          <tbody>{rows.map(([percentile, marks]) => <tr key={percentile}>
            <td>{percentile}</td><td>{marks}</td>
            {eligible && <td>{(eligible.score - marks > 0 ? '+' : '') + Number((eligible.score - marks).toFixed(2))}</td>}
          </tr>)}</tbody></table>
      </div>
      {alternate90[year] && <p>Estimates differ by source. <a href={alternate90.url} target="_blank" rel="noreferrer">Tarkashastra</a> puts the 90th-percentile reference at {alternate90[year][section]} marks for this section.</p>}
      <p>Published reference marks do not assign you a percentile or predict an admissions cutoff. The practice score excludes any exam-wide penalty for unattempted questions. <a href={markingSource} target="_blank" rel="noreferrer">Official 2026 marking rules</a></p>
    </> : <p>No supported sectional marks-to-percentile reference was found for this year.</p>}
  </section>
}
