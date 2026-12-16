export const practiceMarking = { correct: 1, wrong: -0.25, skipped: 0 }
export const timerPresets = [5, 10, 15, 20, 30, 45, 55, 60, 90]

export function defaultTestMinutes(type, section) {
  if (type !== 'full-paper') return 0
  return section === 'DM' ? 45 : 55
}

export function shuffledTest(ids, recent = {}, random = Math.random) {
  const key = JSON.stringify(ids.slice().sort())
  const bySet = new Map()
  for (const id of ids) {
    const set = id.split('#', 1)[0]
    if (!bySet.has(set)) bySet.set(set, [])
    bySet.get(set).push(id)
  }
  const blocks = [...bySet.values()]
  for (let index = blocks.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    ;[blocks[index], blocks[other]] = [blocks[other], blocks[index]]
  }
  const previous = recent[key]
  let order = blocks.flat()
  if (blocks.length > 1 && previous?.length === order.length && order.every((id, index) => id === previous[index])) {
    // The first block changes while its linked questions keep their relative order.
    blocks.push(blocks.shift())
    order = blocks.flat()
  }
  const next = Object.entries(recent).filter(([id]) => id !== key)
  next.push([key, order])
  return { order, recent: Object.fromEntries(next.slice(-30)) }
}
