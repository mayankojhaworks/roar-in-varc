/* Isolated print-preview document. No session, localStorage, or exam state. */
(() => {
  'use strict';
  const save = document.getElementById('qsSavePdf');
  const close = document.getElementById('qsClosePdf');
  const status = document.getElementById('qsPdfStatus');
  const main = document.getElementById('main');
  if (!save || !close || !status || !main) return;
  let ready = false;
  // SVG diagrams from different solutions can use the same internal ID.
  // Namespace each diagram's references in the export DOM, without changing
  // any path, label, position or other source geometry.
  for (const [i, svg] of [...main.querySelectorAll('svg')].entries()) {
    const ids = new Map([...svg.querySelectorAll('[id]')].map(n=>[n.id,'qs-diagram-'+i+'-'+n.id]));
    for (const el of svg.querySelectorAll('*')) {
      for (const attr of [...el.attributes]) {
        let value = attr.value;
        if (attr.name === 'id' && ids.has(value)) value = ids.get(value);
        else {
          value = value.replace(/url\(#([^)]*)\)/g,(m,id)=>ids.has(id)?'url(#'+ids.get(id)+')':m);
          if ((attr.localName==='href') && value.startsWith('#') && ids.has(value.slice(1))) value = '#'+ids.get(value.slice(1));
        }
        if (value !== attr.value) el.setAttributeNS(attr.namespaceURI, attr.name, value);
      }
    }
  }
  async function prepare() {
    save.disabled=true; ready=false;
    save.textContent='Preparing PDF…';status.textContent='Loading equations, diagrams and fonts…';
    const images=[...main.querySelectorAll('img')];
    for(const img of images) img.loading='eager';
    const results=await Promise.all(images.map(async img=>{
      try { await img.decode(); return img.naturalWidth>0; }
      catch { return img.complete && img.naturalWidth>0; }
    }));
    if(document.fonts?.ready) await document.fonts.ready;
    // Math renderer runs on DOMContentLoaded. Wait for layout to update.
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(results.some(ok=>!ok)) {
      status.textContent='One or more original diagrams failed to load. Retry before saving; incomplete papers are not printed.';
      save.textContent='Retry loading diagrams';save.disabled=false; return;
    }
    status.textContent='A4 preview ready. Use Save as PDF in the print dialog.';
    ready=true;save.textContent='Save as PDF';save.disabled=false;
  }
  save.addEventListener('click',()=>{
    if(!ready){ for(const img of main.querySelectorAll('img'))if(!img.naturalWidth){const src=img.getAttribute('src');if(src)img.src=src;} prepare();return; }
    window.print();
  });
  close.addEventListener('click',()=>window.close());
  prepare();
})();
