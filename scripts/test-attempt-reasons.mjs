import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
const q = {id:'cat-1', year:2024, topic:'Algebra', subtopic:'Powers'}
const s = {state:'running', sessionId:'session-1', flagged:{}, skipped:{}, drafts:{[q.id]:'A'}, times:{[q.id]:37}}
const els = {'#attemptReasonText':{value:'  '}, '#attemptReasonError':{textContent:''}}
const P = {reasons:[],sessions:[],progress:{}}
const UI = {pendingReason:{action:'skip',questionId:q.id,sessionId:s.sessionId}}
let writes=true, skipped=0, rendered=0
const context = { P, UI, BY_ID:new Map([[q.id,q]]), session:()=>s, currentQ:()=>q, isMock:()=>false, $:id=>els[id], persist:()=>writes, closeModal:()=>{}, skipQuestion:()=>{skipped++}, render:()=>{rendered++}, crypto:{randomUUID:()=>String(P.reasons.length)}, historyItems:r=>r.items??[], pretty:String, esc:v=>String(v).replaceAll('<','&lt;'), Date, sourceLabel:()=> 'CAT Q1', examOf:()=> 'cat', document:{getElementById:()=>null} }
vm.createContext(context)
vm.runInContext(readFileSync(new URL('../public/quants-smurfs/reason-bank.js',import.meta.url),'utf8'),context)
const run=code=>vm.runInContext(code,context)
run('saveAttemptReason()')
assert.equal(P.reasons.length,0)
assert.equal(s.drafts[q.id],'A')
els['#attemptReasonText'].value='  Could not simplify <x>  '
writes=false
run('saveAttemptReason()')
assert.equal(P.reasons.length,0);assert.equal(s.drafts[q.id],'A');assert.equal(s.skipped[q.id],undefined)
writes=true
run('saveAttemptReason()')
assert.equal(P.reasons.length,1);assert.equal(P.reasons[0].text,'Could not simplify <x>');assert.equal(s.skipped[q.id],true);assert.equal(skipped,1)
assert.match(run('attemptReasonsHTML("cat-1","session-1")'), /Could not simplify &lt;x>/)
assert.match(run('attemptReasonsHTML("cat-1","session-2",true)'), /View previous reasons/)
assert.equal(run('attemptReasonsHTML("cat-1","session-1",true)'), '')
UI.pendingReason={action:'flag',sessionId:s.sessionId,questionId:q.id}
els['#attemptReasonText'].value='Unsure of shortcut'
run('saveAttemptReason()')
assert.equal(P.reasons.length,2);assert.equal(s.flagged[q.id],true);assert.equal(rendered,1)
assert.equal(run('filteredReasons().length'),2)
P.progress[q.id]={lastCorrect:true,lastAt:Date.now()+1000}
assert.equal(run('reasonResolved(P.reasons[0])'),true)
console.log('Mandatory reason validation, storage failure rollback, multi-reason history, escaped rendering and resolution: PASS')
