import { useState } from 'react'
import { estimateSectionPercentile } from './benchmarks'
import PercentileMetric from './PercentileMetric'

const years = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018]

export default function BenchmarkPanel({ section, entries, filterYear }) {
  const [selectedYear, setSelectedYear] = useState('')
  const year = Number(filterYear || selectedYear || entries.at(-1)?.year || years[0])
  const eligible = entries.findLast((entry) => entry.year === year && entry.freshFullPaper && entry.complete)
  const estimate = eligible ? estimateSectionPercentile(year, section, eligible.score) : null
  return <section className="xam-chart-card xam-benchmarks" aria-label="Section benchmark">
    <div className="xam-heading">
      <h3>Section benchmark · XAT {year}</h3>
      <label>Benchmark year <select value={year} disabled={Boolean(filterYear)} onChange={(event) => setSelectedYear(event.target.value)}>
        {years.map((value) => <option key={value}>{value}</option>)}
      </select></label>
    </div>
    <PercentileMetric year={year} section={section} score={eligible?.score} maximum={eligible?.maximum}
      estimate={estimate} day={eligible?.day} />
    {eligible && <p>Latest comparable attempt: {eligible.score} / {eligible.maximum} marks · {eligible.day}</p>}
    {!eligible && <p>Complete a full section on your first recorded exposure to see your benchmark.</p>}
  </section>
}
