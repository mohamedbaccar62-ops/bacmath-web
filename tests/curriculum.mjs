import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {classes,defaultClass} from '../supabase/functions/_shared/teacher.ts';
import {curriculumFor} from '../supabase/functions/_shared/curriculum.ts';

test('all 14 target classes receive only current and previous terms',()=>{
  const pages=[1,null,3,3,4,null,null,7,8,9,10,11,null,null,14,15,16,17,18,null,null];
  assert.equal(classes.flat().length,pages.length);
  classes.flat().forEach((schoolClass,i)=>{
    const previous=[];
    for(const term of [1,2,3]){
      const data=curriculumFor({schoolClass,term});
      if(!pages[i]) {assert.equal(data,undefined);continue;}
      assert.ok(data.source.endsWith('p. '+pages[i]));
      assert.equal(data.trimestre,term);
      assert.ok(data.chapitres.length>20 && data.programme2008.includes('p. '));
      assert.deepEqual(data.acquisPossibles,previous);
      previous.push(data.chapitres);
    }
  });
  assert.deepEqual(curriculumFor({term:1}),curriculumFor({schoolClass:defaultClass,term:1}));
});

test('scanned page and cross-term continuations',()=>{
  const topics=(schoolClass,term)=>curriculumFor({schoolClass,term}).chapitres;
  assert.match(topics('3e Sciences de l’informatique',2),/logique/i);
  assert.match(topics('3e Sciences de l’informatique',3),/numération/);
  assert.doesNotMatch(topics('4e Sciences techniques',1),/intégrales/i);
  for(const term of [2,3]) assert.match(topics('4e Sciences techniques',term),/intégrales/i);
});

const workflow=new URL('../workflows/teacher.sdk.ts',import.meta.url);
test('both n8n prompts carry curriculum guidance',{skip:!existsSync(workflow)},()=>{
  const code=readFileSync(workflow,'utf8').match(/"jsCode": (".*")/)[1];
  const prepare=new Function('$json',JSON.parse(code));
  const plan={schoolClass:'3e Sciences techniques',term:2};
  plan.curriculum=curriculumFor(plan);
  for(const action of ['generate','review']){
    const [{json}]=prepare({body:{action,plan,sources:[{exercises:[{}]}],draft:{exercises:[{}]}}});
    const message=json.messages.find(m=>m.role==='user');
    assert.deepEqual(JSON.parse(message.content).plan.curriculum,plan.curriculum);
  }
});
