import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { availablePracticeDay, dailyQuestions, DAILY_CR_COUNT, DAILY_RC_COUNT, gmatPracticeTotals, indiaDate, parseCrLinks, practiceStatus, previousPracticeDays } from '../src/components/xammunition/practice.js'
import { editTrackingRecord } from '../src/utils/tracking.js'

const source = (file) => readFileSync(new URL('../src/components/xammunition/' + file, import.meta.url), 'utf8')
const crSource = source('gmat-cr-rotation-v1.txt')
const rcSource = source('gmat-rc.json')
// Verified against the launch commit 719fab9. Changes to these inputs would
// silently change historic assignments, so add a new effective-date pool instead.
assert.equal(createHash('sha256').update(crSource).digest('hex'), '92bccc4d9638e820f1e1cc7ea57eb1af1eac589fdcc8ecafc33d986f5a1dbf89')
assert.equal(createHash('sha256').update(rcSource).digest('hex'), '8265e6be478c48b847898ce99a2716e4d1c9bbd43b8f84b779b7f522c447d24b')
const cr = parseCrLinks(crSource)
const rc = JSON.parse(rcSource)
assert.deepEqual(dailyQuestions(cr, '2026-12-07', DAILY_CR_COUNT).map(q => q.id), ['64710','319707','14801','107625','131942','286671','412327','430055','395872','210296'])
assert.deepEqual(dailyQuestions(rc, '2026-12-20', DAILY_RC_COUNT).map(q => q.id), ['397289','258333','329368','279537','276470','416950','260249','383004'])
const today = '2026-12-21'
const dates = previousPracticeDays(today)
assert.equal(dates.length, 14)
assert.equal(dates[0], '2026-12-20')
assert.equal(dates.at(-1), '2026-12-07')
assert.deepEqual(previousPracticeDays('2026-12-07'), [])
for (const date of ['2026-12-06', '2026-12-22', '2026-02-30', 'invalid', null]) assert.equal(availablePracticeDay(date, today), false)
assert.ok(dates.every(day => availablePracticeDay(day, today)))
assert.equal(indiaDate(Date.parse('2026-12-20T18:29:59Z')), '2026-12-20')
assert.equal(indiaDate(Date.parse('2026-12-20T18:30:00Z')), today)
assert.equal(practiceStatus(0, 8), 'Not attempted')
assert.equal(practiceStatus(1, 8), 'In progress')
assert.equal(practiceStatus(8, 8), 'Completed')
const record = editTrackingRecord(undefined, 'Wrong', 100)
const changed = editTrackingRecord(record, 'Correct', 200)
assert.equal(editTrackingRecord(changed, 'Wrong', 10200), changed)
const metrics = gmatPracticeTotals({ '2026-12-20': { a: 'Skipped', b: changed }, [today]: { a: 'Wrong', b: {value: null, editUntil: 1000} } }, { '2026-12-20': { a: 0 }, [today]: { a: { value: 80, editUntil: 10 } } })
assert.deepEqual(metrics, {correct: 1, wrong: 1, skipped: 1, passages: 2, crAccuracy: '50%', rcAccuracy: '40%'})
console.log('Daily practice rotation, range, IST rollover, statuses and historical totals: PASS')
