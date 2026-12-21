(() => {
  'use strict';

  const timeSource = year => ({ name: 'T.I.M.E.', url: `https://time4education.com/catanalysis/past-analyses/cat/${year}` });
  const catKing = { name: 'CATKing XAT handbook', url: 'https://catking.in/storage/media_manager/Mock%20Page/Handbooks/XAT%20-%20Handbook.pdf#page=13' };
  // CAT points are raw QA marks in slot order. Each mark may be a published range.
  const catQA = {
    2021: { source: timeSource(2021), points: [[85, 23, 23, 20], [95, 31, 32, 28], [99, 40, 42, 38]] },
    2022: {
      source: { name: 'Endeavor Careers', url: 'https://www.endeavorcareers.com/cat-2022-exam-analysis/' },
      points: [[80, 14, 13, 14], [85, 16, 15, 16], [90, 20, 19, 21], [95, 25, 25, 26], [98, 31, 30, 32], [99, 35, 34, 36]],
    },
    2023: { source: timeSource(2023), points: [[85, 9, 9, 8], [95, 16, 15, 14], [99, 25, 24, 23]] },
    2024: { source: timeSource(2024), points: [[85, [15, 17], [13, 15], [16, 18]], [95, [25, 27], [22, 24], [26, 28]], [99, [36, 38], [32, 34], [38, 40]]] },
    2025: {
      source: { name: 'IMS revised estimates via MBAUniverse', url: 'https://drupal.mbauniverse.com/sites/default/files/2025-12/CAT%202025%20Score%20vs%20Percentile%20Comparison%20of%20Top%20Experts_0.pdf#page=5' },
      points: [[75, 9, 12, 8], [80, 10, 13, 10], [85, 13, 15, 13], [90, 15, 17, 13], [95, 20, 21, 17], [98, 25, 26, 22], [99, 29, 29, 22], [99.5, 33, 33, 28], [99.9, 41, 40, 35]],
    },
  };
  const xatQADI = {
    2021: {
      source: { name: 'InsideIIM scorecard samples', url: 'https://insideiim.com/xat-2021-score-vs-percentile' },
      points: [[95.5, 13], [97.07, 14], [98.08, 15.48], [99.11, 17.35], [99.76, 20.52], [99.93, 22.77]],
    },
    2022: { source: catKing, points: [[70, 6], [80, 7.75], [90, 10.5], [95, 12.75], [97, 14.25], [99, 17]] },
    2024: { source: catKing, points: [[70, 5], [80, 7], [90, 9], [95, 11], [97, 13], [99, 15]] },
    2025: {
      source: { name: 'Career Launcher', url: 'https://www.careerlauncher.com/cat-mba/xat/xat-score-vs-percentile/' },
      points: [[70, 5.8], [75, 6.6], [80, 7.3], [85, 8.5], [90, 9.7], [95, 11.7], [99, 16.8], [99.5, 17]],
    },
    2026: {
      source: { name: 'Cracku', url: 'https://cracku.in/xat-score-vs-percentile-2027/' },
      points: [[70, 4.3], [75, 5], [80, 5.8], [85, 6.9], [90, 8.3], [92, 9], [95, 10.5], [98, 12.9], [99, 14.7], [99.5, 16], [99.9, 19.4]],
    },
  };

  function percentileAt(points, score, upperBound) {
    const exact = points.filter(([, marks]) => marks === score);
    if (exact.length) return (upperBound ? exact.at(-1) : exact[0])[0];
    const index = points.findIndex(([, marks]) => marks > score);
    if (index === 0) return points[0][0];
    if (index === -1) return points.at(-1)[0];
    const [low, lowMarks] = points[index - 1];
    const [high, highMarks] = points[index];
    return low + (score - lowMarks) * (high - low) / (highMarks - lowMarks);
  }

  function estimatePercentile(exam, year, slot, score, excludedQuestions) {
    if (!Number.isFinite(score)) return null;
    if (excludedQuestions) return { kind: 'excluded' };
    const reference = exam === 'cat' ? catQA[year] : xatQADI[year];
    if (reference && (exam !== 'cat' || [1, 2, 3].includes(slot))) {
      const rows = reference.points.map(row => {
        const marks = row[exam === 'cat' ? slot : 1];
        const [low, high] = Array.isArray(marks) ? marks : [marks, marks];
        return [row[0], low, high];
      });
      if (score < rows[0][1]) return { kind: 'below', value: rows[0][0], rows, source: reference.source };
      if (score > rows.at(-1)[2]) return { kind: 'above', value: rows.at(-1)[0], rows, source: reference.source };
      if (score < rows[0][2] || score > rows.at(-1)[1]) {
        return { kind: 'around', value: (score < rows[0][2] ? rows[0] : rows.at(-1))[0], rows, source: reference.source };
      }
      const lower = percentileAt(rows.map(([p, , high]) => [p, high]), score, false);
      const upper = percentileAt(rows.map(([p, low]) => [p, low]), score, true);
      return { kind: 'direct', lower, upper, rows, source: reference.source };
    }
    if (exam !== 'xat') return null;
    // Keep the same broad QADI curves throughout the fallback range. Adding or
    // dropping years as a score changes can make a higher score rank lower.
    const available = [2022, 2024, 2025, 2026].map(year => [year, xatQADI[year]]);
    if (available.some(([, data]) => score < data.points[0][1] || score > data.points.at(-1)[1])) return { kind: 'unsupported' };
    const mean = available.reduce((sum, [, data]) => sum + percentileAt(data.points, score, false), 0) / available.length;
    return { kind: 'average', lower: Math.max(0, mean - 1.5), upper: Math.min(100, mean + 1.5),
      references: available.map(([year, data]) => ({ year, ...data.source })) };
  }

  const sectionOf = q => q.exam === 'xat' ? 'xat' : 'cat';
  const scored = value => typeof value === 'boolean';
  const submitted = item => item.correct === null || scored(item.correct);
  const quantTime = value => Number.isFinite(value) && value > 0;
  const timeOf = record => record.finished ?? record.started;

  function summarize(rows, recovery) {
    const answered = new Set();
    const first = [];
    let repeats = 0;
    let unknown = 0;
    for (const row of rows) {
      if (!submitted(row.item)) continue;
      answered.add(row.q.id);
      if (row.q.scored === false || !scored(row.item.correct)) continue;
      if (row.first === true) first.push(row);
      else if (row.first === false) repeats++;
      else unknown++;
    }
    const correct = first.filter(row => row.item.correct);
    const times = correct.map(row => row.item.seconds).filter(quantTime).sort((a, b) => a - b);
    const mid = Math.floor(times.length / 2);
    const median = !times.length ? null : times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
    return { answered: answered.size, attempted: first.length, correct: correct.length, repeats, unknown, median,
      timed: times.length, retried: recovery.length, recovered: recovery.filter(row => row.correct).length };
  }

  function buildAnalytics(records, questions, progress, filters) {
    const inExam = q => filters.exam === 'both' || sectionOf(q) === filters.exam;
    const inRange = record => {
      const stamp = timeOf(record);
      return Number.isFinite(stamp) && stamp >= filters.from && stamp < filters.until &&
        (filters.mode === 'all' || (record.revision ? 'revision' : record.mode) === filters.mode) &&
        (!filters.attemptMode || filters.attemptMode === 'all' || (record.attemptMode ?? (record.mode === 'full' ? 'mock' : 'practice')) === filters.attemptMode);
    };
    const sessions = new Map();
    const events = new Map();
    const pool = questions.filter(inExam);
    const byId = new Map(pool.map(q => [q.id, q]));
    for (const record of records) {
      if (!record?.id || sessions.has(record.id)) continue;
      const matched = inRange(record);
      const rows = [];
      const seen = new Set();
      for (const item of Array.isArray(record.items) ? record.items : []) {
        const q = byId.get(item?.id);
        if (!q || seen.has(q.id)) continue;
        seen.add(q.id);
        const row = { item, q, record, matched, first: null };
        rows.push(row);
        if (!events.has(q.id)) events.set(q.id, []);
        const history = events.get(q.id);
        if (submitted(item)) history.push({ row, at: item.at ?? timeOf(record),
          correct: q.scored === false ? null : item.correct, blind: false });
        for (const retry of Array.isArray(item.reattempts) ? item.reattempts : []) {
          if (q.scored !== false && scored(retry?.correct)) history.push({ row, at: retry.at ?? timeOf(record), correct: retry.correct, blind: true });
        }
      }
      if (rows.length || record.exam === filters.exam || filters.exam === 'both') sessions.set(record.id, { record, rows, matched });
    }
    const recovery = [];
    const missed = [];
    for (const [id, history] of events) {
      history.sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || Number(a.blind) - Number(b.blind));
      const actual = history.filter(event => !event.blind).length;
      const complete = actual > 0 && progress?.[id]?.attempts === actual;
      let seenAnswer = false;
      let hadWrong = false;
      let retried = false;
      let recovered = false;
      let latest = null;
      for (const event of history) {
        const { row, blind, correct } = event;
        if (!blind) {
          if (seenAnswer) row.first = false;
          else if (typeof row.item.firstAttempt === 'boolean') row.first = row.item.firstAttempt;
          else if (complete) row.first = true;
          seenAnswer = true;
        }
        if (!scored(correct)) continue;
        if (row.matched) {
          latest = event;
          if (hadWrong) {
            retried = true;
            recovered ||= correct;
          }
        }
        if (!blind && !correct) hadWrong = true;
      }
      if (retried) recovery.push({ q: byId.get(id), correct: recovered });
      if (latest?.correct === false) missed.push(id);
    }
    const selected = [...sessions.values()].filter(session => session.matched)
      .sort((a, b) => timeOf(b.record) - timeOf(a.record));
    const rows = selected.flatMap(session => session.rows);
    const groups = new Map();
    const topicOf = q => q.topic || 'Other';
    const subtopicOf = q => q.subtopic || q.browse_group || topicOf(q);
    for (const q of pool) {
      const topic = topicOf(q);
      if (!groups.has(topic)) groups.set(topic, { name: topic, pool: 0, rows: [], recovery: [], subs: new Map() });
      const group = groups.get(topic);
      const subtopic = subtopicOf(q);
      if (!group.subs.has(subtopic)) group.subs.set(subtopic, { name: subtopic, pool: 0, rows: [], recovery: [] });
      group.pool++;
      group.subs.get(subtopic).pool++;
    }
    for (const row of rows) {
      const group = groups.get(topicOf(row.q));
      group.rows.push(row);
      group.subs.get(subtopicOf(row.q)).rows.push(row);
    }
    for (const row of recovery) {
      const group = groups.get(topicOf(row.q));
      group.recovery.push(row);
      group.subs.get(subtopicOf(row.q)).recovery.push(row);
    }
    const byName = (a, b) => a.name.localeCompare(b.name);
    const topics = [...groups.values()].sort(byName).map(group => ({ name: group.name, pool: group.pool,
      ...summarize(group.rows, group.recovery), subtopics: [...group.subs.values()].sort(byName).map(sub => ({
        name: sub.name, pool: sub.pool, ...summarize(sub.rows, sub.recovery),
      })) }));
    return { ...summarize(rows, recovery), pool: pool.length, topics, missed, comparable: selected.length,
      partial: selected.filter(({ record }) => record.partial || !record.items?.length || record.items.length < record.questions).length,
      sessions: selected.map(({ record, rows }) => ({ record, ...summarize(rows, []) })) };
  }

  window.QuantPerformance = { buildAnalytics, estimatePercentile };
})();
