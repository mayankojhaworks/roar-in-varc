import assert from 'node:assert/strict'
globalThis.window = {}
await import('../public/quants-smurfs/performance.js')
const { buildAnalytics } = window.QuantPerformance
const questions = ['a','b','c','d'].map(id => ({ id, exam:'cat', topic:'Algebra' }))
const records = [
  { id:'old-full', mode:'full', exam:'cat', finished:1, questions:1, items:[{id:'a', response:'A', correct:true, firstAttempt:true}] },
  { id:'old-drill', mode:'focused', exam:'cat', finished:2, questions:1, items:[{id:'b', response:'A', correct:false, firstAttempt:true}] },
  { id:'full-practice', mode:'full', attemptMode:'practice', exam:'cat', finished:3, questions:1, items:[{id:'c', response:'A', correct:true, firstAttempt:true}] },
  { id:'mock-drill', mode:'mixed', attemptMode:'mock', exam:'cat', finished:4, questions:1, items:[{id:'d', response:'A', correct:false, firstAttempt:true}] },
]
const filters = {exam:'both', mode:'all', from:0, until:Infinity}
const ids = (attemptMode, mode='all') => buildAnalytics(records, questions, {}, {...filters, mode, attemptMode}).sessions.map(row=>row.record.id)
assert.deepEqual(ids('all'), ['mock-drill','full-practice','old-drill','old-full'])
assert.deepEqual(ids('mock'), ['mock-drill','old-full'])
assert.deepEqual(ids('practice'), ['full-practice','old-drill'])
assert.deepEqual(ids('mock','full'), ['old-full'])
assert.deepEqual(ids('practice','full'), ['full-practice'])
assert.deepEqual(ids(undefined), ids('all'))
console.log('Legacy attempt modes and independent session/attempt-mode analytics filters: PASS')
