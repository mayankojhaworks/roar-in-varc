/* Quant Smurfs: export completed-session questions without changing bank or progress.
 * The browser's own PDF/print pipeline preserves vector MathML, SVG and selectable text.
 */
(() => {
  'use strict';
  const base = new URL('./', document.currentScript?.src || location.href).href;
  const labels = {
    paper: 'Question Paper',
    solutions: 'Question Paper with Solutions',
    revision: 'Revision PDF'
  };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  function getRows(record) {
    if (!record || record.partial || !Array.isArray(record.items) ||
        !Number.isInteger(record.questions) || record.questions < 1 ||
        record.items.length !== record.questions || record.items.some(item => !BY_ID.has(item?.id))) return null;
    return record.items.map((item, index) => ({ item, q: BY_ID.get(item.id), number: index + 1 }));
  }
  function isRevision(row) {
    const item = row.item;
    // Use the original session outcomes, not later blind reattempts.
    // Include every unanswered/skipped question, but not a scored-null answered
    // (unscored) question unless it was explicitly skipped or flagged.
    return item.correct === false || Boolean(item.flagged || item.skipped) ||
      (item.correct !== true && item.correct !== null);
  }
  function rowsFor(record, mode) {
    const rows = getRows(record);
    if (!rows || !Object.hasOwn(labels, mode)) return null;
    return mode === 'revision' ? rows.filter(isRevision) : rows;
  }
  function heading(row) {
    return '<header class="question-heading"><strong>Question '+row.number+'</strong><span>'+escape(sourceLabel(row.q))+'</span></header>';
  }
  function question(row) {
    const q = row.q;
    const options = q.question_type === 'MCQ'
      ? '<div class="paper-options">'+optionKeys(q).map(key =>
          '<div class="paper-option"><span class="option-letter">'+escape(optionLabel(q,key))+'.</span><div class="choice-value">'+
          (q.options_html?.[key] || escape(q.options?.[key]))+'</div></div>').join('')+'</div>'
      : '<div class="answer-blank">Answer: ____________________</div>';
    return '<article class="paper-question" data-session-number="'+row.number+'">'+heading(row)+
      '<div class="qbody">'+questionBody(q, true)+'</div>'+options+(q.question_post_html || '')+'</article>';
  }
  function solution(row) {
    const {q} = row;
    // Keep original option labels and exact stored answer / caveat.
    const solutionLabel = !isScored(q) ? 'Unscored question' : 'Accepted answer';
    const answer = isScored(q) ? escape(q.correct_answer) : '';
    return '<article class="paper-solution" data-session-number="'+row.number+'">'+heading(row)+
      '<p class="accepted"><strong>'+solutionLabel+'</strong>'+(answer ? ': '+answer : '')+'</p>'+
      solutionSteps(q)+(q.fig ? '<div class="figure">'+q.fig+'</div>' : '')+
      (q.source_solution_caveat ? '<p class="source-caveat">'+escape(q.source_solution_caveat)+'</p>' : '')+'</article>';
  }
  function key(row) {
    const {q} = row;
    if (!isScored(q)) return 'Unscored';
    if (q.question_type==='MCQ') {
      const acceptedKeys = optionKeys(q).filter(k=>accepted(q,k));
      if (acceptedKeys.length) return acceptedKeys.map(k=>escape(optionLabel(q,k))).join(', ');
    }
    return escape(q.correct_answer);
  }
  function markedAnswers(record) {
    return '<section class="marked-answers"><h2>Your marked answers</h2><p class="paper-note">Original session responses in question order. Later reattempts are not included.</p><div class="marked-grid">'+
      getRows(record).map(({item,q,number})=>{
        const response = item.response;
        const marked = response === undefined || response === null || String(response).trim() === '' ? 'Not marked' :
          q.question_type === 'MCQ' ? optionLabel(q,response) : String(response);
        const draft = marked !== 'Not marked' && item.correct === undefined && !item.skipped ? ' (draft)' : '';
        return '<div><strong>Q'+number+'</strong><span>'+escape(marked+draft)+'</span></div>';
      }).join('')+'</div></section>';
  }
  function documentHTML(record, mode) {
    const rows = rowsFor(record, mode);
    if (!rows?.length) return null;
    const title = labels[mode];
    const exam = ({cat:'CAT',xat:'XAT',both:'CAT & XAT'})[record.exam] || 'CAT / XAT';
    const filename = 'ROAR-in-VARC-Quant-Smurfs-'+mode+'-'+String(record.finished || record.started || Date.now()).slice(0,13);
    const summary = escape(historyDate(record));
    const questionCount = rows.length + (mode==='revision' ? ' of '+record.questions : '') + ' questions';
    const solutions = mode !== 'paper'
      ? '<section class="solutions-section"><h2>Answer key</h2><div class="answer-key">'+rows.map(row=>'<div><strong>Q'+row.number+'</strong><span>'+key(row)+'</span></div>').join('')+'</div>'+
        '<h2>Detailed solutions</h2>'+rows.map(solution).join('')+'</section>' : '';
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<meta name="color-scheme" content="light"><base href="'+escape(base)+'"><title>'+escape(filename)+'</title>'+
      '<link rel="stylesheet" href="test-pdf-print.css"><script defer src="math-renderer.js"><\/script><script defer src="test-pdf-preview.js"><\/script></head>'+
      '<body><div class="pdf-toolbar"><div><strong>'+escape(title)+'</strong><small>Select Save as PDF in your browser’s print dialog.</small></div>'+
      '<button type="button" id="qsSavePdf" disabled>Preparing PDF…</button><button type="button" id="qsClosePdf">Close</button>'+
      '<p id="qsPdfStatus" role="status">Loading equations, diagrams and fonts…</p></div>'+
      '<main id="main" class="paper"><header class="paper-header"><div class="brand">ROAR IN VARC <span>·</span> QUANT SMURFS</div>'+
      '<h1>'+escape(title)+'</h1><p>'+escape(exam)+' · '+reportName(record)+' · '+escape(questionCount)+'</p><p class="date">Session completed: '+summary+'</p></header>'+
      (mode==='revision' ? '<p class="paper-note">Incorrect, unanswered, skipped or marked-for-review questions from this session. Original session numbering is retained. Answers and solutions follow the question paper.</p>' : '')+
      '<section class="questions-section">'+rows.map(question).join('')+'</section>'+solutions+markedAnswers(record)+
      '</main></body></html>';
  }
  function openPreview(record, mode) {
    const html = documentHTML(record, mode);
    if (!html) { notify('No complete question data is available for this PDF.'); return false; }
    // Open synchronously while the click activation is still available.
    const preview = window.open('', '_blank');
    if (!preview) { notify('Allow pop-ups for ROAR in VARC to open the PDF preview.'); return false; }
    try {
      preview.opener = null;
      preview.document.open();
      preview.document.write(html);
      preview.document.close();
      return true;
    } catch (err) {
      preview.close();
      notify('Could not open the PDF preview. Please try again.');
      return false;
    }
  }
  let dialog;
  function openMenu(record) {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'qs-pdf-dialog';
      dialog.setAttribute('aria-labelledby','qsPdfTitle');
      document.body.append(dialog);
    }
    const all = getRows(record);
    if (!all) { notify('The exact question list is unavailable for this older session.'); return; }
    const revision = all.filter(isRevision);
    dialog.innerHTML = '<header class="qs-pdf-dialog-header"><h2 id="qsPdfTitle">Download Test PDF</h2><button class="btn ghost" type="button" data-pdf-close aria-label="Close PDF options">Close</button></header>'+
      '<p>Choose what to include. The original session order, options, equations and diagrams are preserved.</p>'+
      '<div class="qs-pdf-options">'+
      [['paper','Questions only · '+all.length+' questions'],
       ['solutions','Questions, answer key and solutions · '+all.length+' questions'],
       ['revision',revision.length ? 'Incorrect, skipped, unanswered and marked questions · '+revision.length+' questions' : 'No questions to revise in this test']]
      .map(([mode, description])=>'<button type="button" class="qs-pdf-option" data-pdf-mode="'+mode+'"'+(mode==='revision'&&!revision.length?' disabled':'')+'><strong>'+labels[mode]+'</strong><span>'+escape(description)+'</span></button>').join('')+
      '</div><p class="qs-pdf-note">A print-ready A4 preview opens in a new tab. Select Save as PDF to download it.</p>';
    dialog.querySelector('[data-pdf-close]').addEventListener('click',()=>dialog.close());
    dialog.querySelectorAll('[data-pdf-mode]').forEach(button=>button.addEventListener('click',()=>{
      if(openPreview(record,button.dataset.pdfMode))dialog.close();
    }));
    dialog.showModal();
  }
  function mount() {
    const main = document.getElementById('main');
    if (!main) return;
    const update = () => {
      // Only completed result/history pages; never expose answers during tests.
      if (!['result','history-session'].includes(UI.page)) return;
      const target = main.querySelector('.quant-report-actions');
      if (!target || target.querySelector('.qs-pdf-trigger')) return;
      const record = analysisRecord();
      if (!record) return;
      const rows = getRows(record);
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'btn soft qs-pdf-trigger';
      button.textContent = 'Download Test PDF';
      if (!rows) {
        button.disabled = true;
        button.title = 'The original ordered question list is unavailable for this older session.';
        const note = document.createElement('span');
        note.className = 'qs-pdf-unavailable'; note.textContent = 'PDF unavailable: incomplete session record.';
        target.append(button,note);
        return;
      }
      button.addEventListener('click',()=>openMenu(record));
      target.append(button);
    };
    update();
    new MutationObserver(update).observe(main,{childList:true,subtree:true});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
