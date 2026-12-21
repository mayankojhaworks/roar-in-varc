function validAttemptReason(entry){return entry&&typeof entry.id==='string'&&BY_ID.has(entry.questionId)&&typeof entry.sessionId==='string'&&['skip','flag'].includes(entry.action)&&typeof entry.text==='string'&&entry.text.trim()&&Number.isFinite(entry.at);}
function reasonEntries(){return P.reasons.filter(validAttemptReason)}
function openAttemptReason(action){
  flushClock();const s=session(),q=currentQ();if(!s||s.state!=='running'||isMock(s)||!q)return;
  UI.modal='attempt-reason';UI.pendingReason={action,sessionId:s.sessionId,questionId:q.id};
  $('#modalContent').innerHTML=`<h2 id="modalTitle">${action==='skip'?'Why are you skipping?':'Why are you marking for review?'}</h2><p>The timer is paused while you write.</p><label for="attemptReasonText">Your reason (required)</label><textarea id="attemptReasonText" class="fieldinput" rows="3" placeholder="What prevented you from solving confidently?" required></textarea><p id="attemptReasonError" role="alert"></p><div class="modalactions"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="save-attempt-reason" disabled>Save reason &amp; continue</button></div>`;
  $('#modalWrap').classList.add('on');$('#attemptReasonText').focus();
}
function saveAttemptReason(){
  const pending=UI.pendingReason,s=session(),q=currentQ(),value=$('#attemptReasonText')?.value.trim();
  if(!value||!pending||!s||s.state!=='running'||isMock(s)||s.sessionId!==pending.sessionId||q?.id!==pending.questionId)return;
  const entry={...pending,id:crypto.randomUUID(),text:value,at:Date.now(),seconds:s.times[q.id]||0};
  const previous=P.reasons,oldFlag=s.flagged[q.id],oldSkip=s.skipped[q.id],oldDraft=s.drafts[q.id];P.reasons=[...previous,entry];
  if(entry.action==='flag')s.flagged[q.id]=true;else{s.skipped[q.id]=true;delete s.drafts[q.id];}
  if(!persist()){P.reasons=previous;if(oldFlag===undefined)delete s.flagged[q.id];else s.flagged[q.id]=oldFlag;if(oldSkip===undefined)delete s.skipped[q.id];else s.skipped[q.id]=oldSkip;if(oldDraft!==undefined)s.drafts[q.id]=oldDraft;$('#attemptReasonError').textContent='Could not save. Free browser storage and retry.';return;}
  closeModal();UI.pendingReason=null;
  if(entry.action==='skip')skipQuestion(true);else render();
}
function reasonResolved(entry){return P.sessions.some(record=>historyItems(record).some(item=>item.id===entry.questionId&&((item.correct===true&&(item.at||record.finished)>entry.at)||(item.reattempts||[]).some(retry=>retry.correct===true&&retry.at>entry.at))))||Boolean(P.progress[entry.questionId]?.lastCorrect===true&&P.progress[entry.questionId].lastAt>entry.at);}
function reasonLabel(entry){return entry.action==='flag'?'Marked for review':'Skipped'}
function reasonLine(entry){return `<div class="attempt-reason-entry"><strong>${reasonLabel(entry)} · ${new Date(entry.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} · ${pretty(entry.seconds)}</strong><p>${esc(entry.text)}</p><small>${reasonResolved(entry)?'Correct later':'Awaiting a later correct answer'}</small></div>`}
function attemptReasonsHTML(id,sid,hidden=false){
  const all=reasonEntries().filter(entry=>entry.questionId===id);
  const current=all.filter(entry=>entry.sessionId===sid);
  const previous=all.filter(entry=>entry.sessionId!==sid);
  if(hidden)return previous.length?`<details class="attempt-reasons"><summary>View previous reasons (${previous.length})</summary>${previous.slice().reverse().map(reasonLine).join('')}</details>`:'';
  return (current.length?`<section class="attempt-reasons"><h3>Reasons recorded during this attempt</h3>${current.map(reasonLine).join('')}</section>`:'')+(previous.length?`<details class="attempt-reasons"><summary>View other attempts’ reasons (${previous.length})</summary>${previous.slice().reverse().map(reasonLine).join('')}</details>`:'');
}
function filteredReasons(){
 const val=id=>document.getElementById(id)?.value||'';
 return reasonEntries().filter(entry=>{const q=BY_ID.get(entry.questionId);const day=new Date(entry.at+19800000).toISOString().slice(0,10);return (!val('reasonExam')||examOf(q)===val('reasonExam'))&&(!val('reasonYear')||String(q.year)===val('reasonYear'))&&(!val('reasonTopic')||q.topic===val('reasonTopic'))&&(!val('reasonSubtopic')||q.subtopic===val('reasonSubtopic'))&&(!val('reasonAction')||entry.action===val('reasonAction'))&&(!val('reasonStatus')||(val('reasonStatus')==='resolved')===reasonResolved(entry))&&(!val('reasonFrom')||day>=val('reasonFrom'))&&(!val('reasonTo')||day<=val('reasonTo'))&&(!val('reasonSearch')||entry.text.toLowerCase().includes(val('reasonSearch').toLowerCase()));}).sort((a,b)=>b.at-a.at);
}
function reasonBankRows(){let rows=filteredReasons(),ids=new Set(rows.map(r=>r.questionId));return `<p role="status">${rows.length} reasons · ${ids.size} questions</p><button class="btn primary" data-action="reason-revision" ${ids.size?'':'disabled'}>Practise matching questions</button>${rows.map(entry=>{const q=BY_ID.get(entry.questionId);return `<article class="attempt-reason-entry"><strong>${esc(sourceLabel(q))} · ${esc(q.topic)} · ${esc(q.subtopic)}</strong>${reasonLine(entry)}<button class="btn" data-action="reason-single" data-id="${attr(q.id)}">Practise this question</button></article>`}).join('')||'<p>No matching reasons.</p>'}`;}
function reasonBankHTML(){
 let questions=reasonEntries().map(entry=>BY_ID.get(entry.questionId));
 let select=(id,label,values)=>`<label>${label}<select class="select" id="${id}"><option value="">All</option>${values.map(v=>`<option value="${attr(v)}">${esc(v)}</option>`).join('')}</select></label>`;
 return `<section class="card data-card attempt-reasons"><h2>Reason Bank</h2><p>Review reasons from your own practice attempts.</p><div class="reason-filters"><label>Search reasons<input class="fieldinput" id="reasonSearch" type="search"></label>${select('reasonExam','Exam',['cat','xat'])}${select('reasonYear','Year',[...new Set(questions.map(q=>q.year))].sort((a,b)=>b-a))}${select('reasonTopic','Topic',[...new Set(questions.map(q=>q.topic))].sort())}${select('reasonSubtopic','Subtopic',[...new Set(questions.map(q=>q.subtopic))].sort())}<label>Action<select class="select" id="reasonAction"><option value="">All</option><option value="skip">Skipped</option><option value="flag">Marked for review</option></select></label><label>Status<select class="select" id="reasonStatus"><option value="">All</option><option value="pending">Awaiting correct answer</option><option value="resolved">Correct later</option></select></label><label>From<input id="reasonFrom" type="date" class="fieldinput"></label><label>To<input id="reasonTo" type="date" class="fieldinput"></label></div><div id="reasonBankRows">${reasonBankRows()}</div></section>`;
}
