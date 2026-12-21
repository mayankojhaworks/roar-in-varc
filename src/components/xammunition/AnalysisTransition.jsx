import { useEffect } from 'react'

export default function AnalysisTransition({ onReady }) {
  useEffect(() => {
    const timeout = window.setTimeout(onReady, 2500)
    return () => window.clearTimeout(timeout)
  }, [onReady])
  return <section className="roar-analysis-transition" role="status" aria-live="polite" aria-label="Preparing test analysis">
    <div className="roar-analysis-card">
      <span className="roar-analysis-confirm"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="8" stroke="currentColor" /><path d="m6 10 3 3 5-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>Responses saved</span>
      <svg className="roar-analysis-art" viewBox="0 0 280 104" aria-hidden="true">
        <path className="grid" d="M10 18H270M10 44H270M10 70H270M10 96H270" />
        <g>
          <rect className="bar" x="24" y="63" width="30" height="33" rx="4" />
          <rect className="bar" x="72" y="39" width="30" height="57" rx="4" />
          <rect className="bar" x="120" y="56" width="30" height="40" rx="4" />
          <rect className="bar" x="168" y="27" width="30" height="69" rx="4" />
          <rect className="bar" x="216" y="13" width="30" height="83" rx="4" />
        </g>
        <path className="trace" d="M39 57 87 32 135 49 183 20 231 6" />
        {[ [39,57], [87,32], [135,49], [183,20], [231,6] ].map(([x,y]) => <circle key={x} className="point" cx={x} cy={y} r="3" />)}
      </svg>
      <h2>Analysing your performance</h2>
      <p>Preparing your question-by-question breakdown.</p>
      <div className="roar-analysis-rail" aria-hidden="true" />
    </div>
  </section>
}
