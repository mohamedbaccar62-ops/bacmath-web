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
export function latex(doc:Paper,heading:string,answers:boolean) {
  const section=schoolClass(doc.schoolClass);
  const title=(answers?'Corrigé — ':'')+doc.title;
  return String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{amsmath,amssymb,xcolor}
\usepackage[margin=18mm]{geometry}
\definecolor{ink}{HTML}{18364C}
\setlength{\parindent}{0pt}
\setlength{\parskip}{${answers?'2pt':'4pt'}}
\setlength{\emergencystretch}{3em}
\raggedright
\begin{document}
{\small\sffamily ${plain(heading)}\hfill ${section[0]}\textsuperscript{${section.startsWith('1')?'re':'e'}} ${plain(section.slice(section.indexOf(' ')+1))}}\par
{\Large\bfseries\color{ink} ${plain(title)}}\par
{\small\sffamily ${plain(doc.format)} \quad Trimestre ${doc.term} ${doc.minutes?'\\hfill '+doc.minutes+' min':''}}\par
\vspace{3pt}{\color{ink}\hrule}\vspace{3pt}
${doc.exercises.map((e,i)=>String.raw`\medskip
{\large\bfseries\color{ink} Exercice ${i+1}}${e.points?'\\hfill '+e.points+' pts':''}\par\nopagebreak
${lines(answers?e.answer:e.question)}\par`).join('\n')}
\end{document}
`;
}
