export const sections = { VALR: 'VALR', DM: 'Decision Making' }
export const papers = { DM: {}, VALR: {} }
function addPapers(section, files) {
  for (const paper of Object.values(files)) papers[section][paper[0].year] = paper
}
addPapers('DM', import.meta.glob('./dm/*.json', { eager: true, import: 'default' }))
addPapers('VALR', import.meta.glob('./valr/*.json', { eager: true, import: 'default' }))
export const sets = Object.fromEntries(Object.values(papers).flatMap((years) => Object.values(years).flat().map((set) => [set.id, set])))
// Keep each labelled parajumble statement in its own paragraph, including PDF-wrapped statements.
function splitParaJumbleStatements(body) {
  return body.flatMap((block) =>
    /^(?:[A-Z]|\d+)\.[ \t]+/.test(block)
      ? block.split(/\r?\n(?=(?:[A-Z]|\d+)\.[ \t]+)/).map((statement) => statement.replace(/\r?\n[ \t]*/g, ' '))
      : [block]
  )
}

export function questionList(ids) {
  return ids.flatMap((reference) => {
    const [id, number] = reference.split('#')
    const set = sets[id]
    if (!set) return []
    const selected = number ? set.questions.filter((question) => question.number === Number(number)) : set.questions
    return selected.map((question) => ({
      ...question,
      ...(set.section === 'VALR' && set.category === 'Para Jumble'
        ? { body: splitParaJumbleStatements(question.body) }
        : {}),
      id: id + '-' + question.number,
      set,
    }))
  })
}
