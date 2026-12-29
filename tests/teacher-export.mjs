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

test('personalized layouts preserve identity and separate answers across both formats',async()=>{
  const template={school:'Lycée A & B',teacher:'Mme Test',heading:'Année 2026',layout:'classic',logo:''};
  const tex=latex(doc,template,true);
  assert.ok(tex.includes('Lycée A \\& B'));
  assert.ok(tex.includes('Mme Test'));
  assert.ok(tex.includes('\\centering'));
  assert.ok(tex.includes('Corrigé --'));
  assert.ok(!latex(doc,{...template,layout:'modern'},false).includes('\\centering'));
  const xml=await word(doc,template,false).text();
  assert.ok(xml.includes('Lycée A &amp; B')&&xml.includes('w:val="center"'));
  assert.ok(!xml.includes('Réponse privée'));
});

test('logos are embedded as data, never TeX or remote image references',async()=>{
  const logo='data:image/jpeg;base64,/9j/2Q==';
  const tex=latex(doc,{logo,school:'\\input{bad}'},false);
  assert.ok(tex.includes('ffd8ffd9> EI Q'));
  assert.ok(!tex.includes('\\input'));
  const data=await word(doc,{logo},false).text();
  for(const part of ['word/media/logo.jpg','word/_rels/document.xml.rels','r:embed="rLogo"']) assert.ok(data.includes(part));
  for(const bad of ['https://invalid.example/a.jpg','data:image/svg+xml;base64,abcd',logo+'\\end{document}',logo.repeat(2000)]) {
    assert.throws(()=>latex(doc,{logo:bad},false),/invalid/);
  }
});

test('Bac template uses the real section, duration, title, session and coefficient',async()=>{
  const t={layout:'bac',school:'Lycée Al Amal',heading:'Session principale 2025',coefficient:'3'};
  const exam={...doc,title:'Baccalauréat blanc',schoolClass:'4e Sciences expérimentales',minutes:180};
  const tex=latex(exam,t,false);
  const data=await word(exam,t,false).text();
  for(const text of ['BACCALAURÉAT BLANC','LYCÉE AL AMAL','Session principale 2025','Sciences expérimentales','3h']) {
    assert.ok(tex.includes(text));
    assert.ok(data.includes(text));
  }
  assert.ok(tex.includes('\\textbf{3}'));
  assert.ok(data.includes('w:vMerge w:val="restart"'));
  assert.equal(data.match(/<w:tr>/g).length,3);
  assert.ok(!data.includes('Réponse privée'));
  const junior=latex({...doc,minutes:90,schoolClass:'2e Sciences'}, {...t,coefficient:''},true);
  for(const token of ['1h30','CORRIGÉ','2e Sciences','Barème']) assert.ok(junior.includes(token));
  assert.ok(!junior.includes('Coefficient'));
});
