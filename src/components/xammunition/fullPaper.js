// Older Decision Making sets do not include a section field.
export const sectionOf = (set) => set?.section ?? 'DM'

// Validate the actual question membership, not just the number of questions
// or the session label. This also works for shuffled or older saved papers.
export function fullPaperIdentity(session, questions, papers) {
  if (session.type !== 'full-paper' || !questions.length) return null
  const { set } = questions[0]
  const year = set.year
  const section = sectionOf(set)
  const paper = papers[section]?.[year]
  const totals = session.correct + session.wrong + session.skipped
  if (!paper || questions.length !== totals) return null
  const expected = paper.flatMap((item) => item.questions.map((question) => item.id + '-' + question.number))
  const actual = new Set(questions.map((question) => question.id))
  if (actual.size !== totals || expected.length !== totals || !expected.every((id) => actual.has(id))) return null
  return { year, section }
}
