import { useState } from 'react'
import { DAILY_CR_COUNT, DAILY_RC_COUNT, formatDay, previousPracticeDays, practiceStatus, rcScore, scoreDay } from './practice'

export default function DailyPracticeArchive({ day, today, records, rcRecords, onSelect }) {
  const [open, setOpen] = useState(false)
  const days = previousPracticeDays(today)
  function choose(date) {
    setOpen(false)
    onSelect(date)
  }
  return <section className="xam-archive xam-panel" aria-label="Daily practice dates">
    <div className="xam-archive-bar">
      <div className="xam-archive-date">
        <strong>{day === today ? 'Today’s practice' : 'Archived practice'}</strong>
        <time dateTime={day}>{formatDay(day)}</time>
      </div>
      <div className="xam-archive-actions">
        {day !== today && <button type="button" onClick={() => choose(null)}>Back to today</button>}
        <button type="button" aria-expanded={open} aria-controls="xam-archive-list"
          onClick={() => setOpen(!open)}>{open ? 'Hide previous dates' : 'Previous dates'} <span aria-hidden="true">{open ? '▴' : '▾'}</span></button>
      </div>
    </div>
    {open && <div id="xam-archive-list" className="xam-archive-list">
      {days.length ? <ul aria-label="Previous practice dates">{days.map(date => {
        const cr = scoreDay(records[date] ?? {})
        const rc = rcScore(rcRecords[date] ?? {})
        return <li key={date}><button type="button" aria-current={date === day ? 'date' : undefined} onClick={() => choose(date)}>
          <time dateTime={date}>{formatDay(date)}</time>
          <span><strong>RC · {rc.count}/{DAILY_RC_COUNT}</strong><small>{practiceStatus(rc.count, DAILY_RC_COUNT)}</small></span>
          <span><strong>CR · {cr.marked}/{DAILY_CR_COUNT}</strong><small>{practiceStatus(cr.marked, DAILY_CR_COUNT)}</small></span>
          <span aria-hidden="true">→</span>
        </button></li>
      })}</ul> : <p>No earlier sets are available yet.</p>}
    </div>}
  </section>
}
