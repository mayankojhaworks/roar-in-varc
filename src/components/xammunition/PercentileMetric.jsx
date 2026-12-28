import { useId, useRef } from 'react'
import { alternate90, benchmarks, estimateSectionPercentile, markingSource } from './benchmarks'

export default function PercentileMetric({ year, section, score, maximum, estimate, day }) {
  const dialog = useRef(null)
  const trigger = useRef(null)
  const titleId = useId()
  const published = benchmarks[year]
  const rows = published?.[section]
  const name = section === 'DM' ? 'Decision Making' : 'VALR'
  const range = estimate
    ? (estimate.lower === estimate.upper ? '≈' + estimate.lower : estimate.lower + '–' + estimate.upper)
    : 'Not available'
  const below = rows && score < rows[0][1]
  const above = rows && score > rows.at(-1)[1]
  const exact = estimate && estimate.lower === estimate.upper
  return <div className="xam-percentile-summary">
    <div className="xam-percentile-label">
      <span>Estimated sectional percentile</span>
      <button type="button" className="xam-percentile-help" ref={trigger} aria-label="How is the percentile estimated?"
        aria-haspopup="dialog" onClick={() => dialog.current.showModal()}>?</button>
    </div>
    <strong className="xam-percentile-value">{range}</strong>
    <small>{estimate ? (estimate.kind === 'average' ? 'Approximate · other XAT years used' : 'Based on XAT ' + year + ' score data') : 'Available for eligible full-section attempts'}</small>
    <dialog className="xam-dialog xam-percentile-dialog" ref={dialog} aria-labelledby={titleId}
      onClose={() => trigger.current?.focus({ preventScroll: true })}>
      <div className="xam-heading">
        <h2 id={titleId}>How is the percentile estimated?</h2>
        <button type="button" onClick={() => dialog.current.close()}>Close</button>
      </div>
      {estimate ? <>
        <p><strong>Your score: {score} / {maximum} marks</strong> · XAT {year} {name}{day ? ' · ' + day : ''}</p>
        {rows ? <>
          <p>We compare your score with published marks and percentiles from the same XAT year and section.</p>
          <p>{above
            ? 'Your score is higher than the highest published reference point (' + rows.at(-1)[1] + ' marks at ' + rows.at(-1)[0] + ' percentile). We show the range from that percentile up to 100, rather than guessing an exact value.'
            : below
              ? 'Your score is below the lowest published reference point (' + rows[0][1] + ' marks at ' + rows[0][0] + ' percentile). We can only show a range from 0 to that percentile.'
              : exact
                ? 'Your score matches a published reference point, so we show its approximate percentile.'
                : 'Your score falls between two published marks. Their percentiles (' + range + ') form your estimated range.'}</p>
        </> : <>
          <p>We do not have reliable score-to-percentile data for XAT {year}. We estimate what your score would correspond to in the same section across {estimate.years} other XAT years, then take the average.</p>
          <p>We show a range of 1.5 percentile points on either side of that average, limited to 0–100. This is a rough guide, not a statistical confidence interval.</p>
          {estimate.extrapolated && <p>For some years, your score was outside the available marks, so the estimate extends the closest published score trend.</p>}
          <div className="xam-review-table" tabIndex={0} role="region" aria-label="Other XAT year estimates">
            <table><thead><tr><th scope="col">XAT year</th><th scope="col">Estimated percentile</th><th scope="col">Source</th></tr></thead>
              <tbody>{Object.entries(benchmarks).filter(([, data]) => data[section]).map(([referenceYear, data]) => <tr key={referenceYear}>
                <td>{referenceYear}</td><td>{estimateSectionPercentile(referenceYear, section, score)?.value}</td>
                <td><a href={data.source.url} target="_blank" rel="noreferrer">{data.source.name}</a></td>
              </tr>)}</tbody>
            </table>
          </div>
        </>}
      </> : <p>Take a complete single-year sectional mock to get a percentile estimate. Short practice sessions cannot be compared fairly with a full XAT section.</p>}
      {rows && <>
        <p>Reference data: <a href={published.source.url} target="_blank" rel="noreferrer">{published.source.name}</a> ({published.source.kind.toLowerCase()}).</p>
        <div className="xam-review-table" tabIndex={0} role="region" aria-label="Published sectional mark references">
          <table><thead><tr><th scope="col">Marks</th><th scope="col">Percentile</th></tr></thead>
            <tbody>{rows.map(([percentile, marks]) => <tr key={percentile}><td>{marks}</td><td>{percentile}</td></tr>)}</tbody>
          </table>
        </div>
        {alternate90[year] && <p>Different sources can give different estimates. <a href={alternate90.url} target="_blank" rel="noreferrer">Tarkashastra</a> estimates the 90th percentile at {alternate90[year][section]} marks.</p>}
      </>}
      <p>In this sectional mock, you get +1 for each correct answer, lose 0.25 for each wrong answer and get 0 for unanswered questions.</p>
      <p>In XAT 2027, you can leave 12 questions unanswered across Part 1 without losing marks. Each additional unanswered question costs 0.10 marks. We do not apply that overall penalty to an individual sectional mock. <a href={markingSource} target="_blank" rel="noreferrer">Official XAT 2027 marking rules</a>.</p>
      <p>This is a practice estimate, not an official XAT percentile or an admissions cutoff.</p>
    </dialog>
  </div>
}
