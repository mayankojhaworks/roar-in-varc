import { useMemo } from 'react'
import { buildAnalytics, filterAnalytics } from './analyticsData'
import BenchmarkPanel from './BenchmarkPanel'
import { RecoveryChart, TimingChart } from './SessionGraphics'

export default function PostTestCharts({ store, session, onQuestion }) {
  const entry = useMemo(() => {
    const source = buildAnalytics(store.exams, store.reviews).find((item) => item.session.sessionId === session.sessionId)
    if (!source?.rows.length) return null
    // A mixed legacy session has two score lanes. Use all recorded rows for its timing chart.
    const parts = ['VALR', 'DM'].flatMap((section) => filterAnalytics([source], { section }))
    return parts.length === 1 ? parts[0] : {
      ...source,
      score: session.score,
      maximum: parts.reduce((total, part) => total + part.maximum, 0),
      covered: parts.reduce((total, part) => total + part.covered, 0),
      opportunities: parts.reduce((total, part) => total + part.opportunities, 0),
      recovered: parts.reduce((total, part) => total + part.recovered, 0),
    }
  }, [store.exams, store.reviews, session])
  if (!entry) return <p>No chart data is available for this session.</p>
  return <div className="xam-post-test-charts">
    <TimingChart entry={entry} onQuestion={onQuestion} />
    <RecoveryChart entries={[entry]} />
    <BenchmarkPanel section={entry.section} entries={[entry]} sessionOnly />
  </div>
}
