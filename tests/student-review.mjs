import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const review = new Function('$json','$',readFileSync(new URL('../workflows/student-reviewed.js',import.meta.url),'utf8'));
const setup = String.raw`\item On pose $v_n=u_n-2$.`;
const sheet = String.raw`\exercice{1}{4 points}
\begin{enumerate}
\item Calculer $u_1$ pour $u_n=n$. \hfill (2 pts)
${setup}
\begin{enumerate}
\item Calculer $v_1$. \hfill (2 pts)
\end{enumerate}
\end{enumerate}
\corrige
\exercice{1}{4 pts}
\begin{enumerate}
\item $u_1=1$.
\begin{enumerate}
\item $v_1=-1$.
\end{enumerate}
\end{enumerate}`;

function run(doc,text='VERIFIE') {
  const body={options:{type:'Devoir',withSolution:true,points:4}};
  const output='\x60\x60\x60latex\n'+doc+'\n\x60\x60\x60';
  return review({text},()=>({first:()=>({json:{body}}),last:()=>({json:{output}})}))[0].json;
}
test('devoir normalizes both score labels and restores only the unmarked parent',()=>{
  const result=run(sheet);
  assert.equal(result.output.split(setup).length,3);
  assert.equal(result.output.split('\\exercice{1}{4}').length,3);
  assert.equal(result.marks[0].total,4);
  assert.equal(run(result.output.slice(9,-4)).output,result.output);
});
test('devoir still rejects missing answers, wrong scores, malformed labels and unfinished reviews',()=>{
  assert.throws(()=>run(sheet.replace('\\item $v_1=-1$.','')),/numbering mismatch/);
  assert.throws(()=>run(sheet.replace('4 pts','3 pts')),/solution score mismatch/);
  assert.throws(()=>run(sheet.replace('4 points','4 bananas')),/invalid exercise heading/);
  assert.throws(()=>run(sheet,'AVANT\nextrait\nAPRES\n...'),/incomplete review/);
});

test('devoir 93 rejects a global sign claim and incorrect exponential estimates',()=>{
  const problem=sheet.replace('Calculer $u_1$ pour $u_n=n$.',String.raw`Soit $f(x) = (x+1)e^{-x}$. Montrer que, pour tout réel $x$, $f(x) \geq 0$.`)
    .replace('$u_1=1$.',String.raw`$f(1{,}7) = 2{,}7\,e^{-1{,}7} \approx 0{,}497$.`);
  assert.throws(()=>run(problem),/incorrect global sign/);
  const bounded=problem.replace('réel $x$',String.raw`$x \in [0,1]$`);
  assert.throws(()=>run(bounded),/incorrect exponential estimate/);
  assert.equal(run(bounded.replace('497','493')).reviewed,true);
});

const inline = String.raw`\exercice{1}{4}
\begin{enumerate}
\item a) Calculer $u_1$. \hfill (1 pt)

    b) Calculer $u_2$. \hfill (1 pt)
\item a) Calculer $v_1$. \hfill (1 pt)
    b) Calculer $v_2$. \hfill (1 pt)
\end{enumerate}
\corrige
\exercice{1}{4}
\begin{enumerate}
\item
\begin{enumerate}
\item $u_1=1$.
\item $u_2=2$.
\end{enumerate}
\item
\begin{enumerate}
\item $v_1=-1$.
\item $v_2=0$.
\end{enumerate}
\end{enumerate}`;

test('144 accepts matching lettered questions and nested answers without rewriting the paper',()=>{
  assert.equal(run(inline).output,'```latex\n'+inline+'\n```');
});
test('144 rejects missing answers, skipped letters and ambiguous replacements',()=>{
  for(const doc of [inline.replace('\\item $v_2=0$.',''),inline.replace('b) Calculer','c) Calculer'),
      inline.replace('b) Calculer','a) Calculer')])
    assert.throws(()=>run(doc),/numbering mismatch/);
  for(const before of ['Calculer','absent'])
    assert.throws(()=>run(inline,'AVANT\n'+before+'\nAPRES\nAutre\nFIN\nVERIFIE'),/ambiguous edit/);
});
