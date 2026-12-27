import test from 'node:test';
import assert from 'node:assert/strict';
import {latex,word} from '../src/lib/teacherExport.ts';

const doc={title:'Série',term:1,minutes:60,format:'Série',exercises:[{
  question:'1) Vérifier f′(x) = 8/(x + 2)². Justifier.\nu₀ = 1/2\nuₙ₊₁ = √(3uₙ + 4)',
  answer:'Réponse privée',points:2,chapter:'Suites'
}]};
test('typeset math without dropping exponents or prose',()=>{
  const tex=latex(doc,'Lycée',false);
  for(const s of ['Justifier.',String.raw`\dfrac{8}{(x + 2)^{2}}`,String.raw`\sqrt{3u_{n} + 4}`,String.raw`\left\{`]) assert.ok(tex.includes(s),s);
  assert.ok(!tex.includes('privée'));
  assert.ok(latex(doc,'',true).includes('privée'));
});
test('text cannot inject TeX commands',()=>{
  const input=String.raw`\input{bad} % $ \end{document}`;
  const tex=latex({...doc,title:input},input,false);
  assert.ok(!tex.includes('\\input'));
  assert.equal(tex.split('\\end{document}').length,2);
});
test('editable docx separates the subject and solution',async()=>{
  const blob=word(doc,'Test & <test>',false);
  const data=await blob.text();
  assert.ok(data.startsWith('PK') && data.includes('word/document.xml'));
  assert.ok(data.includes('Test &amp; &lt;test&gt;'));
  assert.ok(!data.includes('privée'));
});

test('all class labels export to Word and TeX including the legacy fallback',async()=>{
  const {classes,classLabel}=await import('../supabase/functions/_shared/teacher.ts');
  for(const schoolClass of classes.flat()){
    const paper={...doc,schoolClass};
    assert.ok((await word(paper,'',false).text()).includes(classLabel(schoolClass)));
    assert.ok(latex(paper,'',true).includes(schoolClass.split(' ').slice(1).join(' ').replace('’',"'")));
  }
  assert.ok(latex(doc,'',false).includes('Sciences expérimentales'));
});
