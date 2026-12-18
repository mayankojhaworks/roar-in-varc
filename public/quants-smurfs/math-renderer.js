/* Quant Smurfs – typesetting only. Never modify the question bank or grading data.
 * MathML uses the browser's native math layout; unknown/ambiguous source markup
 * remains in its original form. Only the rendered question/option/solution DOM
 * is touched; all interactions, IDs, and answer values stay as they were.
 */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/1998/Math/MathML';
  const target = '.qbody, .choice-value, .step, .xat-paragraph, .xat-caselet';
  const func = /^(?:log|ln|max|min|sin|cos|tan|cot|sec|csc|gcd|lcm)$/;
  const supMap = Object.fromEntries([... '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ'].map((c,i)=>[c,[...'0123456789+−=()ni'][i]]));
  const subMap = Object.fromEntries([... '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ'].map((c,i)=>[c,[...'0123456789+−=()aehijkl mnoprstuvx'.replace(' ','')][i]]));
  // Explicit mapping for the less common Unicode subscript letters.
  Object.assign(subMap, {'ₐ':'a','ₑ':'e','ₕ':'h','ᵢ':'i','ⱼ':'j','ₖ':'k','ₗ':'l','ₘ':'m','ₙ':'n','ₒ':'o','ₚ':'p','ᵣ':'r','ₛ':'s','ₜ':'t','ᵤ':'u','ᵥ':'v','ₓ':'x'});
  const scriptKind = c => Object.hasOwn(supMap,c) ? 'sup' : Object.hasOwn(subMap,c) ? 'sub' : '';
  const sym = /^[+−–\-×·⋅÷/∕=≠≈≡<>≤≥±∓|‖∣()\[\]{}⌊⌋⌈⌉,;:!%°∞∪∩∈∉⊂⊆∠△√∛∜…⋯∙∝]$/u;
  const letter = /^\p{L}+$/u;
  const node = (tag, children = [], value) => {
    const n = document.createElementNS(NS, tag);
    if (value !== undefined) n.textContent = value;
    for (const c of children) n.append(c);
    return n;
  };
  const row = a => node('mrow',a);
  const notation = new WeakMap();
  function canonical(n) {
    if(n.nodeType===3)return n.textContent;
    const kids=[...n.childNodes].map(canonical);
    if(notation.get(n)==='slash')return kids.join('/');
    if(notation.get(n)==='root')return '√'+kids.join('');
    return kids.join('');
  }
  function radical(items) {const m=node('msqrt',[row(items)]);notation.set(m,'root');return m;}

  function script(base, value, kind) {
    // If the other script was explicitly present, keep both attached to the same base.
    if (kind==='sup' && base.localName==='msub') return node('msubsup',[...base.children,value]);
    if (kind==='sub' && base.localName==='msup') return node('msubsup',[base.children[0],value,base.children[1]]);
    return node(kind==='sup'?'msup':'msub',[base,value]);
  }
  function attach(out, value, kind) {
    if (!out.length) throw Error('script without a base');
    const close = out.at(-1).textContent;
    const open = {')':'(',']':'[','}':'{','⌋':'⌊','⌉':'⌈'}[close];
    let base;
    if (open && out.at(-1).localName==='mo') {
      let depth=0, start=-1;
      for(let i=out.length-1;i>=0;i--){
        if(out[i].localName!=='mo') continue;
        if(out[i].textContent===close) depth++;
        if(out[i].textContent===open && --depth===0){start=i;break;}
      }
      if(start>=0) base=row(out.splice(start));
    }
    if(!base) base=out.pop();
    out.push(script(base,value,kind));
  }
  const isNumericFraction = s => /^[-−]?\d+\s*\/\s*\d+$/.test(s.trim());
  function numericFraction(value) {
    const [a,b] = value.trim().split('/');
    const m=node('mfrac',[row(tokens(a)),row(tokens(b))]);notation.set(m,'slash');return m;
  }
  function lex(s) {
    // Unicode scripts are separated before letter/number tokens are grouped.
    const chars=[...s]; const result=[];
    for(let i=0;i<chars.length;){
      const start=i, c=chars[i], k=scriptKind(c);
      if(k){while(i<chars.length && scriptKind(chars[i])===k)i++; result.push({kind:k,s:chars.slice(start,i).join('')});continue;}
      if(/\s/u.test(c)){while(i<chars.length && /\s/u.test(chars[i]))i++;result.push({kind:'space',s:chars.slice(start,i).join('')});continue;}
      if(/\d/.test(c)){i++;while(i<chars.length && /\d/.test(chars[i]))i++;if(chars[i]==='.'&&/\d/.test(chars[i+1]||'')){i++;while(i<chars.length&&/\d/.test(chars[i]))i++;}result.push({kind:'num',s:chars.slice(start,i).join('')});continue;}
      if(letter.test(c)){i++;while(i<chars.length && letter.test(chars[i])&&!scriptKind(chars[i]))i++;result.push({kind:'word',s:chars.slice(start,i).join('')});continue;}
      i++;result.push({kind:sym.test(c)?'op':'other',s:c});
    }
    return result;
  }
  function tokens(s) {
    const out=[];
    const list=lex(s);
    for(let i=0;i<list.length;i++){
      const t=list[i];
      // A radical over an immediately adjacent parenthesized operand, or a
      // standalone number, has explicit scope. Anything else keeps its glyph.
      if(t.s==='√'&&list[i+1]){
        const next=list[i+1];
        if(next.s==='('){
          let d=0,j=i+1;
          for(;j<list.length;j++){if(list[j].s==='(')d++;else if(list[j].s===')'&&--d===0)break;}
          if(j<list.length){out.push(radical(tokens(list.slice(i+1,j+1).map(x=>x.s).join(''))));i=j;continue;}
        }else if(next.kind==='num'&&(!list[i+2]||['space','op'].includes(list[i+2].kind))&&list[i+2]?.s!=='('){
          out.push(radical(tokens(next.s)));i++;continue;
        }
      }
      if(t.kind==='space'){
        const nonMath=x=>x?.kind==='word'&&!func.test(x.s)&&x.s.length>1&&/^(?:cm|km|mm|kg|Rs|in|of|to|or|and|sec|min|the)$/i.test(x.s);
        if(nonMath(list[i-1])||nonMath(list[i+1])){const space=node('mspace');space.setAttribute('width','0.25em');out.push(space);}
        continue;
      }
      if(t.kind==='sup'||t.kind==='sub'){
        const map=t.kind==='sup'?supMap:subMap;
        const v=[...t.s].map(c=>map[c]).join('');
        attach(out,row(tokens(v)),t.kind);continue;
      }
      if(t.kind==='num') out.push(node('mn',[],t.s));
      else if(t.kind==='op') {
        const n=node('mo',[],t.s);
        // Vertical bars retain exactly their original position; don't infer pairing.
        if(['|','‖','∣'].includes(t.s)) {n.setAttribute('stretchy','false'); n.setAttribute('lspace','0');n.setAttribute('rspace','0');}
        out.push(n);
      }
      else if(t.kind==='word'){
        const w=t.s;
        if(func.test(w)) {const n=node('mi',[],w);n.setAttribute('mathvariant','normal');out.push(n);}
        else if(w.length===1) out.push(node('mi',[],w));
        else if(w.length<=3 && /^[A-Za-z]+$/.test(w) && !/^(?:cm|km|mm|kg|Rs|in|of|to|or|and|sec|min|the)$/i.test(w)) for(const c of w)out.push(node('mi',[],c));
        else out.push(node('mtext',[],w));
      } else out.push(node('mtext',[],t.s));
    }
    return out;
  }
  function children(el){
    const out=[];
    for(const c of el.childNodes){
      if(c.nodeType===3){out.push(...tokens(c.textContent));continue;}
      if(c.nodeType!==1) throw Error('unsupported markup');
      if(c.namespaceURI===NS && c.localName==='math'){out.push(row([...c.children].map(n=>n.cloneNode(true))));continue;}
      const tag=c.localName;
      if(tag==='sup'||tag==='sub'){
        const txt=c.textContent;
        // A slash inside an explicitly delimited script has unambiguous scope.
        const val=c.children.length===0 && isNumericFraction(txt)?numericFraction(txt):row(children(c));
        attach(out,val,tag);continue;
      }
      if(c.matches('.frac') && c.children.length===2 && c.children[0].matches('.num')&&c.children[1].matches('.den')){
        out.push(node('mfrac',[row(children(c.children[0])), row(children(c.children[1]))]));continue;
      }
      if(c.matches('.rad') && c.children.length===2 && c.children[0].matches('.rad-sign')&&c.children[0].textContent.trim()==='√'&&c.children[1].matches('.rad-body')){
        out.push(radical(children(c.children[1])));continue;
      }
      if(['i','em','b','strong'].includes(tag) || c.matches('.formula')){out.push(...children(c));continue;}
      throw Error('unsupported source markup');
    }
    return out;
  }
  const compact = s => s.replace(/\s/gu,'');
  // Check the complete visible source character sequence for every conversion.
  // A structural fraction or radical is already explicit in the source markup.
  // Compare script-normalised strings, retaining operators and punctuation.
  const norm = s => compact([...s].map(c=>supMap[c]??subMap[c]??c).join(''));
  function makeMath(out, original){
    if(!out.length) return null;
    const m=node('math',[row(out)]);m.setAttribute('class','qs-math');
    // The generated tree must reproduce the complete original character
    // sequence (including the original slash or radical symbol). Only
    // whitespace and the Unicode encoding of explicitly raised/lowered
    // characters may differ. If not, retain the original DOM.
    if(norm(original)!==norm(canonical(m)))return null;
    return m;
  }
  function shell(math){
    const el=document.createElement('span');el.className='qs-math-shell';el.append(math);return el;
  }
  function explicit(el) {
    try{
      // Existing MathML is retained verbatim unless it is part of a mixed formula.
      if(el.matches('.qs-math') || el.closest('math') || el.querySelector(':scope > math') && el.childNodes.length===1)return;
      const m=makeMath(children(el),el.textContent);
      if(m)el.replaceChildren(m);
    }catch{ /* Keep the original HTML intact on unsupported data. */ }
  }
  function mathOnly(s) {
    const t=lex(s);
    return t.every(x=>x.kind!=='other'&&(x.kind!=='word'||x.s.length===1||func.test(x.s)||/^[A-Z]{2,3}$/.test(x.s))) &&
      t.some(x=>x.kind==='op'||x.kind==='sup'||x.kind==='sub');
  }
  // Unmarked source: typeset only runs of explicit equation characters.
  // Do not interpret a slash or bare root as a larger fraction/radical.
  function plain(n, option=false) {
    if(!n.parentElement || n.parentElement.closest('math,.formula,.frac,.rad, sup, sub,script,style'))return;
    const s=n.textContent;
    if(!s.trim())return;
    if(option && mathOnly(s)){
      try{
        const m=makeMath(isNumericFraction(s)?[numericFraction(s)]:tokens(s),s);
        if(m){n.replaceWith(shell(m));return;}
      }catch{}
    }
    const ts=lex(s);
    const allowed=t=>t.kind==='space'||t.kind==='num'||t.kind==='sup'||t.kind==='sub'||t.kind==='op'||(t.kind==='word'&&(t.s.length===1||func.test(t.s)||/^[A-Z]{2,3}$/.test(t.s)));
    const frag=document.createDocumentFragment();
    let changed=false;
    for(let i=0;i<ts.length;){
      if(!allowed(ts[i])){frag.append(ts[i++].s);continue;}
      let end=i;while(end<ts.length&&allowed(ts[end]))end++;
      const run=ts.slice(i,end).map(t=>t.s).join('');
      // Keep boundary whitespace and prose punctuation as written.
      const core=run.trim().replace(/[,;:]+$/,'').trimEnd();
      const prefix=run.slice(0,run.indexOf(core)), suffix=run.slice(prefix.length+core.length);
      const strong=/[=≤≥<>≠∪∩∞|√∣]/u.test(core)||[...core].some(c=>scriptKind(c))||/\b(?:log|ln)\b/.test(core);
      if(core && strong && mathOnly(core)){
        try{
          const m=makeMath(tokens(core),core);
          if(m){frag.append(prefix,shell(m),suffix);changed=true;}else frag.append(run);
        }catch{frag.append(run);}
      }else frag.append(run);
      i=end;
    }
    if(changed)n.replaceWith(frag);
  }
  function upgrade(root){
    if(!root || root.nodeType!==1)return;
    const scopes = root.matches(target)?[root]:[...root.querySelectorAll(target)];
    // Outer scopes own nested ones; avoid processing the same text twice.
    for(const scope of scopes.filter(s=>!scopes.some(p=>p!==s&&p.contains(s)))){
      if(scope.closest('math')||scope.dataset.qsMathDone==='1')continue;
      for(const el of scope.querySelectorAll('.formula'))if(!el.parentElement?.closest('.formula')) explicit(el);
      const walker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
      const texts=[];while(walker.nextNode())texts.push(walker.currentNode);
      for(const t of texts)plain(t,scope.matches('.choice-value')&&scope.childNodes.length===1);
      scope.dataset.qsMathDone='1';
    }
  }
  function start(){
    const main=document.getElementById('main');
    if(!main)return;
    upgrade(main);
    new MutationObserver(records=>{
      for(const record of records)for(const added of record.addedNodes)if(added.nodeType===1 && added.namespaceURI!==NS)upgrade(added);
    }).observe(main,{childList:true,subtree:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
