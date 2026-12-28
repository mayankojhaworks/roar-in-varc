// Published reference points, not an XLRI conversion table. Values are marks.
const catKing = { name: 'CATKing XAT handbook', url: 'https://catking.in/storage/media_manager/Mock%20Page/Handbooks/XAT%20-%20Handbook.pdf#page=13', kind: 'Coaching estimates' }
const careerLauncher = { name: 'Career Launcher', url: 'https://www.careerlauncher.com/cat-mba/xat/xat-score-vs-percentile/', kind: 'Coaching estimates' }
const cracku = { name: 'Cracku historical analysis', url: 'https://cracku.in/xat-score-vs-percentile-2027/', kind: 'Coaching estimates for XAT 2026' }
const insideIim = { name: 'InsideIIM', url: 'https://insideiim.com/xat-2021-score-vs-percentile', kind: 'Published sample points' }

export const benchmarks = {
  2021: {
    source: insideIim,
    VALR: [[88.56, 10], [91.27, 10.76], [97.43, 13.29], [99.47, 15.51]],
    DM: [[90.89, 9.75], [94.95, 10.78], [97.26, 11.3], [99.19, 12.86]],
  },
  2022: { source: catKing, VALR: [[80, 8.25], [90, 9.5], [95, 10.5], [99, 14.75]], DM: [[80, 8.25], [90, 9.5], [95, 10.5], [99, 12.5]] },
  2023: { source: catKing, VALR: [[80, 6.5], [90, 8], [95, 12], [99, 15]], DM: [[80, 6.5], [90, 8], [95, 10.8], [99, 13]] },
  2024: { source: catKing, VALR: [[80, 8], [90, 10], [95, 12], [99, 15]], DM: [[80, 5], [90, 7], [95, 9], [99, 12]] },
  2025: { source: careerLauncher, VALR: [[80, 8.2], [90, 10.3], [95, 12.2], [99, 15.4]], DM: [[80, 9.4], [90, 11], [95, 12.2], [99, 14.7]] },
  2026: { source: cracku, VALR: [[80, 7.8], [90, 9.8], [95, 11.4], [99, 14.6]], DM: [[80, 11], [90, 12.4], [95, 13.5], [99, 15.8]] },
}

export const markingSource = 'https://xatonline.in/assets/pdf/Important_Instructions_XAT_2026.pdf#page=3'

// A separate published estimate to make material source disagreement visible.
export const alternate90 = {
  url: 'https://www.tarkashastra.co.in/xat-score-vs-percentile/',
  2022: { VALR: 10.6, DM: 7.2 },
  2023: { VALR: 12.5, DM: 10.5 },
  2024: { VALR: 11, DM: 11 },
}

// Interpolate score-to-percentile reference points. Outside the published marks
// span, extend the nearest segment and bound the result to a valid percentile.
const clampPercentile = (value) => Math.max(0, Math.min(100, value))
const roundPercentile = (value) => Number(value.toFixed(2))

function estimateFromRows(rows, score) {
  if (!Number.isFinite(score) || !rows || rows.length < 2) return null
  const sorted = [...rows].sort((a, b) => a[1] - b[1])
  const index = sorted.findIndex(([, marks]) => marks >= score)
  const upper = index === -1 ? sorted.length - 1 : Math.max(1, index)
  const [p0, m0] = sorted[upper - 1]
  const [p1, m1] = sorted[upper]
  return {
    value: clampPercentile(p0 + (score - m0) * (p1 - p0) / (m1 - m0)),
    extrapolated: score < sorted[0][1] || score > sorted.at(-1)[1],
  }
}

export function estimateSectionPercentile(year, section, score) {
  const direct = estimateFromRows(benchmarks[year]?.[section], score)
  if (direct) {
    const rows = [...benchmarks[year][section]].sort((a, b) => a[1] - b[1])
    const lower = rows.findLast(([, marks]) => marks <= score)?.[0] ?? 0
    const upper = rows.find(([, marks]) => marks >= score)?.[0] ?? 100
    return { ...direct, value: roundPercentile(direct.value), lower, upper, kind: 'year' }
  }
  const estimates = Object.values(benchmarks)
    .map((reference) => estimateFromRows(reference[section], score)).filter(Boolean)
  if (!estimates.length) return null
  // Each available year contributes equally to the same section at the submitted score.
  const value = estimates.reduce((total, estimate) => total + estimate.value, 0) / estimates.length
  return {
    kind: 'average', value: roundPercentile(value),
    lower: roundPercentile(clampPercentile(value - 1.5)),
    upper: roundPercentile(clampPercentile(value + 1.5)),
    years: estimates.length, extrapolated: estimates.some((estimate) => estimate.extrapolated),
  }
}

