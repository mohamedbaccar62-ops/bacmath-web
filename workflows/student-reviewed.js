const agent = $('AI Agent').last().json;
const orig = agent.output || '';
const review = ($json.text || '').trim().replace(/\r\n/g, '\n');
function check(ok, reason) { if (!ok) throw new Error('review_failed: ' + reason); }
const fence = orig.match(/^\s*([^`]*)```latex\s*([\s\S]*?)```/i);
check(fence && fence[2].includes('\\exercice{'), 'missing document');
const body = fence[2];
const {prompt:request='', options} = $('Webhook').first(0, 0).json.body;
const noSolution = options?.withSolution === false || /(?:\bsans\s+(?:(?:le|les|de)\s+)?corrig[ée]s?(?!\p{L})|(?:^|[.,;!?])\s*sans\s+(?:la\s+)?solutions?\b)/iu.test(request);
const needsSolution = !noSolution && (options?.withSolution === true || /\\corrige\b/.test(body) || /\b(?:corrig[ée]|solution)/i.test(request));
if (needsSolution) {
  check(/\\corrige\b/.test(body), 'missing solution');
}
check(review !== 'NIVEAU_INADAPTE','difficulty mismatch');
check(!/^REFUS\b/i.test(review),'review refused');
const lines = review.split('\n');
check(lines.pop() === 'VERIFIE', 'incomplete review');
const points = /\\hfill\s*\(\s*(\d+(?:[,.]\d+)?)[~\s]*p(?:oin)?ts?\.?\s*\)/gi;
const edits = [];
while (lines.length) {
  check(lines.shift() === 'AVANT', 'invalid edit');
  const mid = lines.indexOf('APRES'), end = lines.indexOf('FIN');
  check(mid > 0 && end > mid+1, 'incomplete edit');
  const from = lines.slice(0,mid).join('\n'), to = lines.slice(mid+1,end).join('\n');
  lines.splice(0,end+1);
  while (lines.length && !lines[0].trim()) lines.shift();
  if (from===to || from.replace(points,'')===to.replace(points,'')) continue;
  const at = body.indexOf(from);
  check(from.trim() && to.trim() && at >= 0 && at === body.lastIndexOf(from), 'ambiguous edit');
  // A rewrite of a single answer can omit its opening list marker.
  const marker = from.match(/^(\s*\\item\b(?:\[[^\]]*\])?\s*)/);
  const restore = marker && !/\\(?:item\b|begin\{enumerate\}|end\{enumerate\})/.test(from.slice(marker[0].length)+to);
  edits.push({at,from,to:restore ? marker[0]+to : to});
}
let tex = body, boundary = body.length;
for (const {at,from,to} of edits.sort((a,b)=>b.at-a.at)) {
  check(at+from.length <= boundary, 'overlapping edits');
  tex = tex.slice(0,at)+to+tex.slice(at+from.length);
  boundary = at;
}
// Handle a long prose conclusion emitted outside display mode.
tex = tex.replace(/^(\\boxed\{\\text\{[^\n]{35,}\})\s*$/gm, (line,box,i,s) =>
  s.slice(0,i).trimEnd().endsWith('\\]') || /\\end\{enumerate\}$/.test(s.slice(0,i).trimEnd()) ? '\\['+box+'\\]' : line);
const figures = s => JSON.stringify(s.match(/\\begin\{(?:tikzpicture|axis)\}[\s\S]*?\\end\{(?:tikzpicture|axis)\}/g)||[]);
check(figures(tex)===figures(body), 'figure modified');
check(!tex.includes('```') && !/\\(?:input|include|write|openout|usepackage|documentclass)\b/.test(tex), 'invalid LaTeX');
const headings = s => JSON.stringify(s.match(/\\exercice\{[^}]*\}\{[^}]*\}|\\corrige\b/g));
check(headings(tex)===headings(body), 'changed headings');
tex = tex.replace(/(\\begin\{enumerate\}(?:\[[^\]]*\])?\s*)(?=\\begin\{enumerate\})/g, '$1\\item\n');
function outline(s) {
  // Compare literal subquestions with nested enumerate lists without editing the PDF.
  // Only accept a contiguous sequence starting at a), one label per line.
  s = s.replace(/\\item\s+a\)[ \t]+([\s\S]*?)(?=\\item\b|\\(?:begin|end)\{(?:enumerate|itemize|description)\}|$)/g,
    (block,first)=>{
      const labels=first.split(/\n[ \t]*([a-z])\)[ \t]+/);
      if (labels.length===1) return block;
      for(let i=0;i<labels.length;i+=2) {
        check(labels[i].trim() && (!i || labels[i-1]===String.fromCharCode(97+i/2)), 'numbering mismatch');
      }
      return '\\item\\begin{enumerate}'+'\\item '.repeat((labels.length+1)/2)+'\\end{enumerate}';
    });
  const stack = [], events = [];
  for (const [token] of s.matchAll(/\\(?:begin|end)\{(?:enumerate|itemize|description)\}|\\item\b/g)) {
    if (token.startsWith('\\begin')) stack.push(token.slice(6));
    else if (token.startsWith('\\end')) check(stack.pop()===token.slice(4),'broken list');
    else if (stack.at(-1)==='{enumerate}') events.push(stack.length);
  }
  check(!stack.length,'unfinished list');
  return events.join(',');
}
// The PDF macro adds the unit. Normalize only numeric score labels after checking edits.
tex = tex.replace(/(\\exercice\{[^{}\n]+\}\{)[ \t]*(\d+(?:[,.]\d+)?)[ \t~]*(?:p(?:oin)?ts?\.?)?[ \t]*\}/gi,
  (_,prefix,score)=>prefix+score+'}');
const parts = tex.split(/\\corrige\b/);
const quarters = x => Number(x.replace(',','.'))*4;
const positive = x => Number.isSafeInteger(x) && x>0 && x<=80;
const scores = [];
function validateSection(section, solution) {
  let count=0;
  const result=section.replace(/\\exercice\{([^}]+)\}\{([\d,.]+)\}([\s\S]*?)(?=\\exercice\{|$)/g,(block,id,label,content)=>{
    const total=quarters(label);
    check(positive(total),'invalid exercise score');
    const values=[...content.matchAll(points)].map(m=>quarters(m[1]));
    check(values.every(positive),'invalid quarter points');
    check((content.match(/\\hfill\s*\([^()\n]*\bp(?:oin)?ts?\.?\s*\)/gi)||[]).length<=values.length,'unknown marks');
    const index=count++;
    if (solution) {
      const ref=scores[index];
      check(ref && id===ref.id && total===ref.total,'solution score mismatch');
      if (!values.length) return block;
      check(values.length===ref.values.length,'different marking schemes');
      let k=0;
      return block.replace(points,()=>ref.labels[k++]);
    }
    check(values.length>0 && values.length<=total,'missing or excessive marks');
    let delta=total-values.reduce((a,b)=>a+b,0);
    check(Math.abs(delta)<=4,'score discrepancy over one point');
    const adjusted=delta!==0;
    // Allocate each quarter where it changes the relative weight least.
    const original=values.slice();
    while(delta) {
      const direction=Math.sign(delta);
      let best=-1;
      for(let i=0;i<values.length;i++) {
        if(values[i]+direction<1) continue;
        if(best<0 || (values[i]+direction/2)/original[i]*direction < (values[best]+direction/2)/original[best]*direction) best=i;
      }
      check(best>=0,'cannot allocate marks');
      values[best]+=direction;
      delta-=direction;
    }
    check(values.every(positive) && values.reduce((a,b)=>a+b,0)===total,'invalid mark total');
    const labels=values.map(x=>'\\hfill ('+String(x/4).replace('.',',')+' '+(x>4?'pts':'pt')+')');
    scores.push({id,total,values,labels,adjusted});
    let k=0;
    return block.replace(points,()=>labels[k++]);
  });
  check(count && count===(section.match(/\\exercice\b/g)||[]).length,'invalid exercise heading');
  if(solution) check(count===scores.length,'missing correction');
  return result;
}
parts[0]=validateSection(parts[0],false);
if(noSolution) {
  parts.splice(1);
  parts[0]=parts[0].replace(/(?:\\(?:newpage|clearpage)\s*)+$/,'');
}
if(parts[1]!==undefined) parts[1]=validateSection(parts[1],true);
const asked=[...request.matchAll(/\b(\d+(?:[,.]\d+)?)\s*(?:points?|pts?)\b/gi)];
const sum=scores.reduce((a,b)=>a+b.total,0);
if(options?.type==='Exercice') check(scores.length===1,'single exercise required');
if(options?.type==='Examen complet') check(scores.length===4 && sum===80,'exam total');
if(options?.points!=null) check(sum===options.points*4,'requested total mismatch');
else if(asked.length===1 && !/par exercice|chacun/i.test(request)) check(sum===quarters(asked[0][1]),'requested total mismatch');
if(!options && /(?:examen|sujet|bac)\s+complet/i.test(request)) check(sum===80,'exam total');
// Restore a missing unscored setup item only when all numbered answers align.
if (needsSolution && parts.length===2) {
  const exercise = /\\exercice\{[^}]+\}\{[^}]+\}/g;
  const questions = parts[0].split(exercise).slice(1);
  let index=0;
  parts[1]=parts[1].replace(/\\exercice\{[^}]+\}\{[^}]+\}[\s\S]*?(?=\\exercice\{|$)/g,answer=>{
    const question=questions[index++];
    check(question,'missing correction');
    if (outline(question)===outline(answer)) return answer;
    const list=/\\begin\{enumerate\}/g;
    check(question.match(list)?.length===2 && answer.match(list)?.length===2,'numbering mismatch');
    const setup=question.split(list)[1].split(/\\item\b/).pop().trim();
    if (setup.length>500 || /[\r\n]|\\(?:label|ref|input|include|write|newcommand|exercice|corrige)\b/.test(setup) || !/^On (?:pose|désigne|considère|note)\b/i.test(setup) ||
        /\\(?:hfill|begin|end|item)\b|[?%]|\b(?:montrer|calculer|déterminer|justifier|prouver|résoudre)\b/i.test(setup)) check(false,'numbering mismatch');
    const at=answer.lastIndexOf('\\begin{enumerate}');
    const candidate=answer.slice(0,at)+'\\item '+setup+'\n'+answer.slice(at);
    check(outline(question)===outline(candidate),'numbering mismatch');
    return candidate;
  });
}
tex=parts.join('\\corrige');
if (needsSolution) check(parts.length===2 && outline(parts[0])===outline(parts[1]),'numbering mismatch');
for (const m of tex.matchAll(/\(\s*\\sqrt\{(\d+)\}\s*\)\s*\^\{?2\}?\s*=\s*(\d+)(?=\s*(?:[.]?\s*\\\]|[.]?\s*\$))/g))
  check(Number(m[1])===Number(m[2]), 'incorrect squared root');
// Exact coefficient checks for explicit (ax+b)e^(kx) exercises with integer coefficients.
function verifyExponential(statement, solution) {
  const clean = s => s.replace(/\\(?:left|right|big|Big)\b|\\[,;!]|[ \t]/g,'');
  const q = clean(statement), all = q + '\n' + clean(solution);
  const coeff = s => s==='-' ? -1 : !s || s==='+' ? 1 : Number(s);
  const defs = [...q.matchAll(/f\(x\)=\(([+-]?\d*)x([+-]\d+)\)e\^\{([+-]?\d*)x\}(?=\$|\\\]|[.,;\n]|$)/g)];
  if (defs.length!==1) return;
  const [,u,v,t] = defs[0], a=coeff(u), b=Number(v), k=coeff(t);
  if (!a || !k || [a,b,k].some(n=>Math.abs(n)>10000)) return;
  // A nonconstant affine factor changes sign on R; the exponential is positive.
  const globalSign=/montrerque,?pourtout(?:réel\$x\$|\$x\\in\\(?:R|mathbb\{R\})\$),?\$f\(x\)(?:\\geq?|\\leq?|>|<)0\$[.,;]/i;
  check(!globalSign.test(q),'incorrect global sign');
  // Check directly stated decimal estimates, including a single expanded product.
  const decimal = s => Number(s.replace('{,}', '.').replace(',', '.'));
  for(const [,arg,estimate] of all.matchAll(/f\(([+-]?\d+(?:\{,\}\d+)?)\)(?:=[+-]?\d+(?:\{,\}\d+)?e\^\{[+-]?\d+(?:\{,\}\d+)?\})?\\approx([+-]?\d+\{,\}\d+)(?=[<>=.$,;]|\\(?:quad|qquad)|\n|$)/g)) {
    const x=decimal(arg), expected=(a*x+b)*Math.exp(k*x);
    const digits=estimate.split('{,}')[1].length;
    if (Number.isFinite(expected) && digits<=8)
      check(Math.abs(expected-decimal(estimate)) <= 0.500001*10**(-digits)+Math.abs(expected)*1e-14,'incorrect exponential estimate');
  }
  const slope=a*k, intercept=a+b*k, critical=-intercept/slope;
  for (const line of all.split('\n')) {
    const rhs=line.match(/f(?:'|\\prime|\^\{\\prime\})\(x\)=([^$\n]+)/)?.[1];
    if (!rhs) continue;
    for (const step of rhs.split('=')) {
      const m=step.match(/^([+-]?)\(([^()]+)\)e\^\{([+-]?\d*)x\}(?=$|[.,;]|\\\])/);
      if (!m) continue;
      const direct=m[2].match(/^([+-]?\d*)x([+-]\d+)?$/);
      const reverse=m[2].match(/^([+-]?\d+)([+-]\d*)x$/);
      if (!direct && !reverse) continue;
      const sign=coeff(m[1]);
      const p=coeff(direct ? direct[1] : reverse[2]), r=Number(direct ? direct[2] || 0 : reverse[1]);
      check(sign*p===slope && sign*r===intercept && coeff(m[3])===k, 'incorrect exponential derivative');
    }
  }
  // Only match a full real-line table with one critical point.
  for (const row of all.matchAll(/\$x\$&\$-\\infty\$&&\$([+-]?\d+)\$&&\$\+?\\infty\$\\\\\s*(?:\\hline\s*)?\$f'\(x\)\$&&\$([+-])\$&\$0\$&\$([+-])\$&/g)) {
    check(Number(row[1])===critical && row[2]===(slope<0?'+':'-') && row[3]!==row[2], 'incorrect exponential extremum');
  }
  if (/\$x\$&\$-\\infty\$&&\$[+-]?\d+\$&&\$\+?\\infty\$/.test(all)) {
    for (const m of all.matchAll(/(?:du)?(maximum|minimum):\$f\(([+-]?\d+)\)=([^$\n]+)\$/gi)) {
      check(Number(m[2])===critical && (m[1].toLowerCase()==='maximum')===(slope<0),'incorrect exponential extremum');
      const value=m[3].split('=').pop();
      const product=value.match(/^([+-]?\d*)e(?:\^\{([+-]?\d+)\})?$/);
      const ratio=value.match(/^\\d?frac\{([+-]?\d+)\}\{e\}$/);
      if (product || ratio) {
        const factor=product ? coeff(product[1]) : Number(ratio[1]);
        const power=product ? Number(product[2] || 1) : -1;
        check(factor*k===-a && power*slope===-k*intercept,'incorrect exponential extremum');
      }
    }
  }
  if (a>0 && k<0 && intercept<=0) {
    for(const eq of q.matchAll(/f\(x\)=([+-]?\d+)\$admet,sur\$\[0[;,]\+\\infty\[\$,uneuniquesolution/g))
      check(Number(eq[1])>0 && Number(eq[1])<=b,'impossible exponential root');
  }
}
const statements=parts[0].split(/\\exercice\{[^}]*\}\{[^}]*\}/).slice(1);
const solutions=(parts[1] || '').split(/\\exercice\{[^}]*\}\{[^}]*\}/).slice(1);
statements.forEach((s,i)=>verifyExponential(s,solutions[i] || ''));
// Only handle explicit integer affixes and literal claims about their quotient.
function verifyComplex(statement) {
  const s = statement.replace(/\s+/g,'').replace(/z_\{([A-Z])\}/g,'z_$1');
  const values = new Map();
  for (const [,id,a,b] of s.matchAll(/z_([A-Z])=([+-]?\d{1,5})([+-]\d{0,5})i(?=\\(?:q?quad|,)|[.,;$]|$)/g)) {
    values.set(id,[Number(a),Number(b.length===1?b+'1':b)]);
  }
  for (const [,id,x,y] of s.matchAll(/z_([A-Z])=\\d?frac\{z_([A-Z])\}\{z_([A-Z])\}(?=[.$,;]|$)/g)) {
    if (!values.has(x) || !values.has(y)) continue;
    const [a,b]=values.get(x), [c,d]=values.get(y);
    const real=a*c+b*d, imag=b*c-a*d;
    check(c!==0 || d!==0,'undefined complex quotient');
    const claim = s.match(new RegExp('Montrerque\\$z_'+id+'\\$est(?:un)?(réelstrictementnégatif|réelstrictementpositif|imaginairepur|réel)'))?.[1];
    if (claim) check(claim==='imaginairepur' ? real===0 : imag===0 &&
      (claim==='réel' || (claim.endsWith('négatif') ? real<0 : real>0)), 'incorrect complex quotient');
  }
}
statements.forEach(verifyComplex);
// Store only short fingerprints, never the user's document.
function fingerprint(s) {
  let a=5381,b=0;
  for (let i=0;i<s.length;i++) {
    a=(Math.imul(a,33)^s.charCodeAt(i))>>>0;
    b=(Math.imul(b,31)+s.charCodeAt(i))>>>0;
  }
  return a.toString(36)+'-'+b.toString(36);
}
const user=$('Webhook').first().json.body.user_id;
const owner=user ? fingerprint(user) : '';
const signatures=statements.map(s=>s.replace(points,'').replace(/\\(?:begin|end)\{enumerate\}|\\item\b|\s+/g,'').toLowerCase()).filter(s=>s.length>=45).map(fingerprint);
if(owner && typeof $getWorkflowStaticData==='function') {
  const history=$getWorkflowStaticData('global').recentExercises?.[owner]?.items || [];
  check(!signatures.some(s=>history.includes(s)),'repeated exercise');
}
return [{json:{owner,signatures,output:'```latex\n'+tex.trim()+'\n```', reviewed:true, mathSection:/\bsection\s+(?:de\s+)?math(?:s|[ée]matiques?)?\b/i.test(request), marks:scores.map(s=>({id:s.id,total:s.total/4,adjusted:s.adjusted})), corrections:edits.length}}];
