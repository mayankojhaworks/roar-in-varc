// Read-only completed-session export. Never modifies session or reattempt data.
const modes = { paper: 'Question Paper', solutions: 'Question Paper with Solutions', revision: 'Revision PDF' }
const letters = 'ABCDE'
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

function contentHTML(lines, base, verse = false) {
  if (verse) return '<div class="verse">'+esc(lines.join('\n'))+'</div>'
  let html = '', rows = []
  const flush = () => {
    if (!rows.length) return
    html += '<div class="xat-table"><table><thead><tr>'+rows[0].map(cell=>'<th>'+esc(cell)+'</th>').join('')+'</tr></thead><tbody>'+
      rows.slice(1).map(row=>'<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
    rows = []
  }
  for (const line of lines) {
    if (line.startsWith('Train Numbers') && line.includes(' | ')) flush()
    if (line.includes(' | ')) { rows.push(line.split(' | ')); continue }
    flush()
    const image = line.match(/^\{\{VALR_IMAGE:(\d{4}-q\d+-cartoon\.(?:png|jpg))\}\}$/)
    if (image) html += '<img class="xat-figure" src="'+esc(new URL('xammunition/valr/'+image[1],base).href)+'" alt="Cartoon for this question">'
    else if (line.trim()) html += '<p>'+esc(line)+'</p>'
  }
  flush()
  return html
}

export function sessionPdfRows(session, questions) {
  const total = session.correct + session.wrong + session.skipped
  if (!Array.isArray(session.ids) || !Number.isInteger(total) || total < 1 || questions.length !== total ||
      new Set(questions.map(q=>q.id)).size !== total || !session.answers || typeof session.answers !== 'object') return null
  return questions.map((q,index)=>{
    const marked = session.answers[q.id]
    const correct = session.questions?.[q.id]?.answer ?? q.answer
    return { q, number:index+1, marked, correct, revision: !marked || marked !== correct || Boolean(session.flags?.[q.id]) }
  })
}

export function sessionPdfHTML(session, questions, mode, label, base) {
  const all = sessionPdfRows(session, questions)
  if (!all || !Object.hasOwn(modes,mode)) return null
  const rows = mode === 'revision' ? all.filter(r=>r.revision) : all
  if (!rows.length) return null
  const heading = r => '<header class="question-heading"><strong>Question '+r.number+'</strong><span>XAT '+esc(r.q.set.year)+' · '+esc(r.q.set.section ?? 'DM')+' · Q'+esc(r.q.number)+'</span></header>'
  let previousSet
  const questionsHTML = rows.map(r=>{
    const q = r.q, set = q.set
    const passage = set.passage.length && previousSet !== set.id
      ? '<div class="xat-caselet"><h3>'+ (set.section==='VALR'?'Passage':'Caselet')+'</h3>'+contentHTML(set.passage,base,set.category==='Poetry')+'</div>' : ''
    previousSet = set.id
    const options = q.options.map((choice,i)=>'<div class="paper-option"><span class="option-letter">'+letters[i]+'.</span><div>'+contentHTML(choice,base)+'</div></div>').join('')
    return '<article class="paper-question">'+heading(r)+passage+'<div class="qbody">'+contentHTML(q.body,base)+'</div><div class="paper-options">'+options+'</div></article>'
  }).join('')
  const solutions = mode === 'paper' ? '' : '<section class="solutions-section"><h2>Answer key</h2><div class="answer-key">'+rows.map(r=>'<div><strong>Q'+r.number+'</strong><span>'+esc(r.correct)+'</span></div>').join('')+'</div><h2>Detailed solutions</h2>'+
    rows.map(r=>'<article class="paper-solution">'+heading(r)+'<p class="accepted"><strong>Correct answer: '+esc(r.correct)+'</strong></p>'+contentHTML(r.q.solution,base)+'</article>').join('')+'</section>'
  const responses = '<section class="marked-answers"><h2>Your marked answers</h2><p class="paper-note">Original session responses, in original question order. Unanswered questions are shown as “Not marked”. Later reattempts are not included.</p><div class="marked-grid">'+
    all.map(r=>'<div><strong>Q'+r.number+'</strong><span>'+esc(r.marked || 'Not marked')+'</span></div>').join('')+'</div></section>'
  const title = modes[mode]
  const date = new Date(session.completedAt)
  const stamp = Number.isFinite(date.getTime()) ? date.toISOString().slice(0,10) : 'saved-session'
  const formatted = Number.isFinite(date.getTime()) ? date.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}) : 'Date unavailable'
  const assets = new URL('quants-smurfs/',base).href
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>ROAR-in-VARC-Xammunition-'+mode+'-'+stamp+'</title>'+
    '<link rel="stylesheet" href="'+esc(assets+'test-pdf-print.css')+'"><script defer src="'+esc(assets+'test-pdf-preview.js')+'"></script>'+
    '<style>.qbody p,.paper-option p,.paper-solution p,.xat-caselet p{white-space:pre-wrap;margin:0 0 6pt}.paper-question:has(.xat-caselet),.paper-question:has(.xat-table){break-inside:auto}.verse{white-space:pre-wrap;margin:6pt 0;line-height:1.5}.paper-option div{min-width:0}</style></head>'+
    '<body><div class="pdf-toolbar"><div><strong>'+esc(title)+'</strong><small>Select Save as PDF in the print dialog.</small></div><button type="button" id="qsSavePdf" disabled>Preparing PDF…</button><button type="button" id="qsClosePdf">Close</button><p id="qsPdfStatus" role="status">Loading images and fonts…</p></div>'+
    '<main id="main" class="paper"><header class="paper-header"><div class="brand">ROAR IN VARC · XAMMUNITION</div><h1>'+esc(title)+'</h1><p>'+esc(label)+' · '+rows.length+(mode==='revision'?' of '+all.length:'')+' questions</p><p class="date">Session completed: '+esc(formatted)+'</p></header>'+
    (mode==='revision'?'<p class="paper-note">Incorrect, unanswered or marked-for-review questions. Original numbering is retained. The final answer sheet covers the entire original session.</p>':'')+
    '<section class="questions-section">'+questionsHTML+'</section>'+solutions+responses+'</main></body></html>'
}

export function openSessionPdf(session, questions, mode, label) {
  const base = new URL(import.meta.env.BASE_URL,window.location.origin)
  const html = sessionPdfHTML(session,questions,mode,label,base)
  if (!html) return 'The original question data is not available for this session.'
  const tab = window.open('','_blank')
  if (!tab) return 'Allow pop-ups to open the PDF preview.'
  try {
    tab.opener = null
    tab.document.open()
    tab.document.write(html)
    tab.document.close()
    return ''
  } catch {
    tab.close()
    return 'Could not open the PDF preview. Please try again.'
  }
}
