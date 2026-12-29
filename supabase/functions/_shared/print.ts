import { schoolClass, type Paper } from './teacher.ts';

const symbols: Record<string,string> = {
  '≤':'leq','≥':'geq','≠':'neq','≈':'approx','∞':'infty','∈':'in','∉':'notin','∪':'cup','∩':'cap',
  'ℝ':'mathbb{R}','ℕ':'mathbb{N}','ℤ':'mathbb{Z}','ℂ':'mathbb{C}','ℚ':'mathbb{Q}','ℓ':'ell',
  '→':'to','↦':'mapsto','⇒':'Rightarrow','⟹':'implies','⇔':'iff','∀':'forall','∃':'exists',
  '×':'times','÷':'div','∫':'int','∑':'sum','π':'pi','α':'alpha','β':'beta','γ':'gamma',
  'Δ':'Delta','θ':'theta','μ':'mu','ν':'nu','λ':'lambda','σ':'sigma','ω':'omega','φ':'varphi',
  '±':'pm','∅':'varnothing','·':'cdot','⊂':'subset','⟶':'longrightarrow','∣':'mid','≡':'equiv',
};
const escape:Record<string,string>={'\\':'textbackslash{}','{':'{','}':'}','&':'&','%':'%','#':'#','$':'$','_':'_','^':'textasciicircum{}','~':'textasciitilde{}'};
function plain(text:string) {
  return Array.from(text.normalize('NFC'),c=>{
    if(c in escape) return '\\'+escape[c];
    if(c in symbols) return '$\\'+symbols[c]+'$';
    if(c==='°') return '$^\\circ$';
    if(c==='…') return '...';
    if(c==='•') return '\\textbullet{}';
    if(c==='−') return '-';
    if(c===' '||c===' ') return '~';
    if(c==='’') return "'";
    if(c==='–'||c==='—') return '--';
    if(!/[ -~À-ÿŒœ«»]/.test(c)) return '[U+'+c.codePointAt(0)!.toString(16)+']';
    return c;
  }).join('');
}
const scripts='₀₁₂₃₄₅₆₇₈₉₊₋ₙₖₐᵢ⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ';
function math(value:string) {
  let s=value.replace(/−/g,'-').replace(/′/g,"'").replace(/[₀-₉₊₋ₙₖₐᵢ]+|[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ]+/gu,part=>
    (scripts.indexOf(part[0])<16?'_':'^')+'{'+Array.from(part,c=>'0123456789+-nkai0123456789+-n'[scripts.indexOf(c)]).join('')+'}');
  s=s.replace(/√\(([^()]*)\)|√(\d+|[a-zA-Z](?:_\{[^}]*\})?)/g,(_,a,b)=>'\\sqrt{'+(a||b)+'}');
  // Fractions with a single atom or a balanced parenthesized expression.
  const side=String.raw`(?:\((?:[^()]|\([^()]*\))*\)|\d*[a-zA-Zℓνμπ](?:_\{[\w+-]+\})?|\d+)(?:\^\{[\w+-]+\})?`;
  s=s.replace(new RegExp('('+side+')\\s*/\\s*('+side+')','g'),(_,a,b)=>{
    const group=(v:string)=>v.startsWith('(')&&v.endsWith(')')?v.slice(1,-1):v;
    return '\\dfrac{'+group(a)+'}{'+group(b)+'}';
  });
  s=s.replace(/\b(lim|ln|log|sin|cos|tan|exp)\b/g,'\\$1').replace(/\*/g,'\\cdot ');
  s=s.replace(/\\lim\s+([nkx])\s*→\s*([+-]?∞)/g,'\\lim_{$1→$2}');
  return Array.from(s,c=>symbols[c]?'\\'+symbols[c]+' ':c==='√'?'\\surd ':c).join('');
}
// Only this alphabet enters math mode. Backslashes, braces and TeX control characters never come from input.
const token=/\b(?:lim|ln|log|sin|cos|tan|exp)\b|(?<!\p{L})[a-zA-Z](?![a-zA-ZÀ-ÿ'’])|[0-9₀-₉₊₋ₙₖₐᵢ⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿπℓℝℕℤℂℚαβγΔθμνλσωφ√∞≤≥≠≈∈∉∪∩→↦⇒⟹⇔∀∃×÷∫∑±∅⊂⟶∣≡−′+*/=<>()[\] -]/gu;
function inline(text:string) {
  const spans:{start:number;end:number}[]=[];
  for(const m of text.matchAll(token)) {
    const last=spans[spans.length-1];
    if(last?.end===m.index) last.end+=m[0].length;
    else spans.push({start:m.index!,end:m.index!+m[0].length});
  }
  let result='',at=0;
  for(const {start,end} of spans) {
    const raw=text.slice(start,end);
    result+=plain(text.slice(at,start));
    const part=raw.trim();
    result+=part&&/[^ ()[\]-]/.test(part)?raw.replace(part,()=>'$'+math(part)+'$'):plain(raw);
    at=end;
  }
  return result+plain(text.slice(at));
}
function lines(text:string) {
  const parts=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  const out:string[]=[];
  for(let i=0;i<parts.length;i++) {
    const line=parts[i];
    if(/^[A-Za-zν]₀\s*=/.test(line)&&/^[A-Za-zν]ₙ₊₁\s*=/.test(parts[i+1]||'')) {
      out.push('\\smallskip\\(\\left\\{\\begin{tabular}{@{}l@{}}'+inline(line)+'\\\\'+inline(parts[++i])+'\\end{tabular}\\right.\\)\\smallskip');
      continue;
    }
    const label=line.match(/^(\d+[.)]\s*(?:[a-z]\))?|[a-z]\))\s+/);
    out.push(label?'\\hangindent=2em '+(label[1].match(/^[a-z]/)?'\\hspace*{1em}':'')+'\\textbf{'+plain(label[1])+'} '+inline(line.slice(label[0].length)):inline(line));
  }
  return out.join('\\par\n');
}
export type PrintTemplate = {
  school:string; teacher:string; heading:string; logo:string; coefficient:string; layout:'bac'|'classic'|'modern';
};

export function printTemplate(value:unknown):PrintTemplate {
  const raw=typeof value==='string'?{heading:value}:value;
  if(!raw || typeof raw!=='object') throw Error('invalid');
  const fields=raw as Record<string,unknown>;
  function field(key:string,max:number) {
    const s=fields[key]??'';
    if(typeof s!=='string'||s.length>max) throw Error('invalid');
    return s.trim();
  }
  const logo=field('logo',48000);
  if(logo && !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(logo)) throw Error('invalid');
  return {school:field('school',100),teacher:field('teacher',80),heading:field('heading',120),
    coefficient:field('coefficient',8),layout:fields.layout==='bac'?'bac':fields.layout==='classic'?'classic':'modern',logo};
}

// Inline JPEG data keeps the downloaded pdfLaTeX file self-contained.
// Only hex digits enter the PDF image stream, never user-supplied commands.
function logoTex(uri:string) {
  if(!uri) return '';
  const hex=Array.from(atob(uri.split(',')[1]),c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');
  return String.raw`\begin{minipage}[c]{18mm}\leavevmode\hbox to 16mm{\vrule width0pt height16mm%
\pdfliteral{q 45 0 0 45 0 0 cm BI /W 192 /H 192 /CS /RGB /BPC 8 /F [/AHx /DCT] ID
${hex.match(/.{1,100}/g)!.join('\n')}> EI Q}\hss}\end{minipage}%`;
}

export function examHeader(doc:Paper,t:PrintTemplate,answers:boolean) {
  const [year,...track]=schoolClass(doc.schoolClass).split(' ');
  const hours=Math.floor(doc.minutes/60), minutes=doc.minutes%60;
  const duration=hours ? hours+'h'+(minutes?String(minutes).padStart(2,'0'):'') : minutes+' min';
  const points=doc.exercises.reduce((sum,e)=>sum+e.points,0);
  return {
    institution:['République tunisienne',t.school,t.teacher].filter(Boolean),
    title:((answers?'Corrigé — ':'')+(doc.title.trim()||doc.format)).toUpperCase(),
    session:t.heading||'Trimestre '+doc.term,
    rows:[
      [{label:'Épreuve',value:'Mathématiques'},year==='4e'?{label:'Section',value:track.join(' ')}:{label:'Classe',value:schoolClass(doc.schoolClass)}],
      [{label:'Durée',value:doc.minutes?duration:'—'},
       t.coefficient?{label:'Coefficient de l’épreuve',value:t.coefficient}:
       points?{label:'Barème',value:String(points).replace('.',',')+' pts'}:{label:'Année',value:year}]
    ]
  };
}

function examTex(doc:Paper,t:PrintTemplate,answers:boolean) {
  const h=examHeader(doc,t,answers);
  const box=(width:string,content:string)=>String.raw`\fbox{\parbox[c]{\dimexpr${width}mm-2\fboxsep-2\fboxrule\relax}{\centering\rule[-1.4mm]{0pt}{5.9mm}${content}}}`;
  const row=(left:string,right:string)=>box('52',left)+' & '+box('62',right)+String.raw`\\\hline`;
  const detail=({label,value}:{label:string;value:string})=>String.raw`{\sffamily\footnotesize ${plain(label)} :} \textbf{${plain(value)}}`;
  return String.raw`\begingroup
\setlength{\tabcolsep}{1.3pt}\setlength{\fboxsep}{1.1pt}\setlength{\arrayrulewidth}{0.6pt}
\setlength{\parskip}{0pt}\small
\noindent\begin{tabular}{|c|@{}c@{}}\hline
\fbox{\parbox[c]{50mm}{\centering\footnotesize\bfseries
${t.logo?logoTex(t.logo)+'\n\\par':''}
${h.institution.map(x=>plain(x.toUpperCase())).join('\\par\n')}}}
&\begin{tabular}{c|c|}\hline
${row('\\bfseries '+plain(h.title),'\\large\\bfseries '+plain(h.session))}
${h.rows.map(([a,b])=>row(detail(a),detail(b))).join('\n')}
\end{tabular}\\\hline
\end{tabular}\par\endgroup\medskip`;
}

export function latex(doc:Paper,heading:string|PrintTemplate,answers:boolean) {
  const t=printTemplate(heading);
  const classic=t.layout!=='modern';
  const section=schoolClass(doc.schoolClass);
  const title=(answers?'Corrigé — ':'')+doc.title;
  const identity=[t.school,t.teacher,t.heading].filter(Boolean).map(plain).join('\\par\n');
  const label=section[0]+'\\textsuperscript{'+(section.startsWith('1')?'re':'e')+'} '+plain(section.slice(section.indexOf(' ')+1));
  return String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{amsmath,amssymb,xcolor}
\usepackage[margin=18mm]{geometry}
\definecolor{ink}{HTML}{${classic?'111111':'18364C'}}
\definecolor{accent}{HTML}{${classic?'111111':'006F6B'}}
\setlength{\parindent}{0pt}
\setlength{\parskip}{${answers?'2pt':'4pt'}}
\setlength{\emergencystretch}{3em}
\raggedright
\begin{document}
${t.layout==='bac'?examTex(doc,t,answers):String.raw`${logoTex(t.logo)}
\begin{minipage}[c]{\dimexpr\linewidth-${t.logo?'18':'0'}mm\relax}
${classic?'\\centering':'\\sffamily'}
${identity?'{\\small '+identity+'}\\par':''}
{\Large\bfseries\color{ink} ${plain(title)}}\par
{\small ${label} \enspace -- \enspace ${plain(doc.format)} \enspace -- \enspace Trimestre ${doc.term}${doc.minutes?' \\enspace -- \\enspace '+doc.minutes+' min':''}}
\end{minipage}\par
\vspace{4pt}{\color{accent}\hrule height ${classic?'0.6':'1.5'}pt}\vspace{3pt}`}
${doc.exercises.map((e,i)=>String.raw`\medskip
{\large${classic?'':'\\sffamily'}\bfseries\color{accent} Exercice ${i+1}}${e.points?'\\hfill '+e.points+' pts':''}\par\nopagebreak
${lines(answers?e.answer:e.question)}\par`).join('\n')}
\end{document}
`;
}
