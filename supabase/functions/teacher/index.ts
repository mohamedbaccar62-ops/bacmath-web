import { scanPages, visionPages, photoInfo, uncertain } from '../_shared/photoPages.ts';
import { checkOriginality, embeddingText } from '../_shared/originality.ts';
import { curriculumFor } from '../_shared/curriculum.ts';
import { latex } from '../_shared/print.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { schoolClass, classes, maxBytes, replacement, teachingStyle, normalizeVectors, paper, plan, uuid, validateGeneration, type Paper } from '../_shared/teacher.ts';

const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info'};
const reply=(body:unknown,status=200)=>Response.json(body,{headers:cors,status});
const fail=(error:string,status=400)=>reply({error},status);
const env=(key:string)=>Deno.env.get(key) || '';

Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:cors});
  if(req.method!=='POST') return fail('method',405);
  const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
  const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!token) return fail('unauthorized',401);
  const {data:{user}}=await db.auth.getUser(token);
  if(!user) return fail('unauthorized',401);
  const owner=user.id;
  const {data:profile}=await db.from('profiles').select('role').eq('id',owner).single();
  if(profile?.role!=='prof') return fail('forbidden',403);
  const table='teacher_documents';
  const bucket=db.storage.from('teacher-pdfs');
  const path=(id:string)=>owner+'/'+id+'.pdf';
  const read=()=>db.from(table).select('id,kind,state,content,created_at').eq('owner_id',owner);
  const update=(id:string,changes:Record<string,unknown>)=>db.from(table).update(changes).eq('owner_id',owner).eq('id',id);
  let pending='';
  try {
    if(Number(req.headers.get('content-length'))>maxBytes+65536) return fail('size',413);
    const upload=req.headers.get('content-type')?.includes('multipart/form-data');
    const form=upload?await req.formData():null;
    const input=form?{action:'upload',file:form.get('file'),schoolClass:form.get('schoolClass')??undefined}:await req.json();
    const target=schoolClass(input.schoolClass);
    const {action,id}=input;
    const endpoint=env('TEACHER_WEBHOOK_URL');
    const secret=env('TEACHER_WEBHOOK_SECRET');
    async function workflow(payload:unknown,timeout=95000,suffix='') {
      if(!endpoint.startsWith('https://')||!secret) throw Error('configuration');
      const response=await fetch(endpoint+suffix,{method:'POST',redirect:'error',signal:AbortSignal.timeout(timeout),
        headers:{'content-type':'application/json','X-Teacher-Secret':secret},body:JSON.stringify(payload)});
      if(!response.ok) throw Error(response.status>=500||[408,429].includes(response.status)?'unavailable':'workflow');
      return response.json();
    }
    async function embed(input:string[],timeout=25000) {
      const output=await workflow({action:'embed',input},timeout);
      return normalizeVectors(output.vectors,input.length);
    }
    if(action==='photoAnswers') {
      if(!uuid(id)||input.confirmed!==true) return fail('invalid');
      const {data:source}=await read().eq('id',id).eq('kind','source').maybeSingle();
      if(!source?.content?.scan) return fail('missing',404);
      const doc=paper(input.content);
      const missing=doc.exercises.filter(e=>!e.answer);
      if(!missing.length||missing.length>8||missing.some(e=>uncertain.test(e.question))) return fail('invalid');
      const draft={...doc,exercises:missing};
      const spec={schoolClass:doc.schoolClass,term:doc.term,curriculum:curriculumFor(doc),format:'Série',count:missing.length};
      const solved=await workflow({action,plan:spec,draft},65000);
      if(solved.exercises?.length!==missing.length) throw Error('review');
      const filled=paper({...draft,exercises:missing.map((e,i)=>({...e,answer:solved.exercises[i].answer}))});
      if(filled.exercises.some(e=>!e.answer)) throw Error('review');
      const verdict=await workflow({action:'review',plan:spec,draft:filled},50000);
      const result=verdict.approved===true?filled:verdict.corrected?paper(verdict.corrected):null;
      if(!result||result.exercises.length!==missing.length||
        result.exercises.some((e,i)=>!e.answer||e.question!==missing[i].question||uncertain.test(e.answer))) throw Error('review');
      return reply({answers:result.exercises.map(e=>e.answer)});
    }
    if(action==='pdf') {
      const doc=paper(input.content);
      const answers=input.answers===true;
      if(answers&&doc.exercises.some(e=>!e.answer)) return fail('invalid');
      const heading=typeof input.heading==='string'?input.heading.slice(0,120):'';
      const tex=latex(doc,input.template??heading,answers);
      if(tex.length>225000) return fail('context');
      const result=await workflow({tex},65000,'-pdf');
      if(typeof result.pdf!=='string'||!result.pdf.startsWith('JVBERi')) return fail('compile',502);
      return reply({pdf:result.pdf});
    }
    if(action==='suggest') {
      if(typeof input.query!=='string'||!input.query.trim()||input.query.length>600) return fail('invalid');
      const [vector]=await embed([input.query.trim()]);
      const {data,error}=await db.rpc('teacher_matches',{p_owner:owner,p_query:vector});
      if(error) return fail('storage',500);
      return reply({matches:data});
    }
    if(['save','delete','open','retry'].includes(action)) {
      if(!uuid(id)) return fail('invalid');
      const {data:row}=await read().eq('id',id).maybeSingle();
      if(!row) return fail('missing',404);
      if(action==='open' && row.kind==='source') {
        const {data}=await bucket.createSignedUrl(path(id),90);
        return data?reply({url:data.signedUrl}):fail('missing',404);
      }
      if(row.state==='processing' && Date.parse(row.created_at)>Date.now()-180000) return fail('busy',409);
      if(action==='delete') {
        if(row.kind==='source' && (await bucket.remove([path(id)])).error) return fail('storage',500);
        const result=await db.from(table).delete().eq('owner_id',owner).eq('id',id);
        return result.error?fail('storage',500):reply({id});
      }
      if(action==='save' && ['ready','review'].includes(row.state)) {
        const content:Paper=paper(input.content);
        if(row.kind==='source'&&row.content?.scan) {
          if(input.confirmed!==true||content.exercises.some(e=>uncertain.test(e.question)||uncertain.test(e.answer)))
            return fail('uncertain');
          const {count,verified,locations}=row.content.scan;
          const refs=input.content?.scan?.locations;
          const mapped=content.exercises.map((_,i)=>Array.isArray(refs)?refs[i]??{}:locations[i]??{});
          content.scan=photoInfo(mapped,count,verified);
        }
        let embeddings:number[][]|null=null;
        if(row.kind==='source') {
          try { embeddings=await embed(content.exercises.map(embeddingText)); }
          catch { /* Keep the corrected source usable even if the index provider fails. */ }
        }
        const {error}=await update(id,{content,state:'ready',embeddings}).select('id').single();
        return error?fail('storage',500):reply({id,indexed:row.kind!=='source'||!!embeddings});
      }
      if(action!=='retry'||row.kind!=='source'||!['processing','failed'].includes(row.state)) return fail('invalid');
    }
    if(!endpoint.startsWith('https://')||!secret) return fail('configuration',503);
    let change:ReturnType<typeof replacement>|undefined;
    if(action==='replace') {
      if(!uuid(id)) return fail('invalid');
      const {data}=await read().eq('id',id).maybeSingle();
      if(!data||!['review','ready'].includes(data.state)||data.kind!=='generation') return fail('missing',404);
      change=replacement(paper(input.content),input.target,input.level,input.instructions);
    }
    const generation=action==='generate'||!!change;
    let style:ReturnType<typeof teachingStyle>=null;
    const spec=change?.spec??(generation?plan(input.plan):null);
    let sources:Paper[]=[];
    let hash:string|null=null;
    let file:File|undefined;
    const archive=generation?await read().in('state',['ready','review']).order('created_at',{ascending:false}).limit(100):null;
    if(archive?.error) return fail('storage',500);
    const library=(archive?.data??[]).filter(r=>r.state==='ready'||r.kind==='generation');
    if(change) {
      sources=[change.source];
      if(JSON.stringify(sources).length>40000) return fail('context');
    } else if(generation) {
      const ids=input.ids;
      if(!Array.isArray(ids)||!ids.length||ids.length>3||!ids.every(uuid)) return fail('invalid');
      const data=library.filter(r=>r.state==='ready'&&ids.includes(r.id));
      if(data.length!==ids.length) return fail('missing',404);
      sources=ids.map((key:string)=>paper(data.find(r=>r.id===key)?.content));
      if(spec?.preserve && (sources.length!==1||sources[0].exercises.length!==spec.count)) return fail('invalid');
      const examples=library.filter(r=>r.kind==='source');
      style=teachingStyle(examples.filter(r=>schoolClass(r.content?.schoolClass)===schoolClass(spec?.schoolClass))
        .slice(0,12).map(r=>paper(r.content)));
      if(JSON.stringify(sources).length>40000) return fail('context');
    } else if(upload) {
      if(!(input.file instanceof File)||input.file.size>maxBytes||await input.file.slice(0,5).text()!=='%PDF-') return fail('size');
      file=input.file;
      const digest=await crypto.subtle.digest('SHA-256',await input.file.arrayBuffer());
      hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
      if((await read().eq('file_hash',hash).maybeSingle()).data) return fail('duplicate',409);
    } else if(action!=='retry') return fail('invalid');
    const now=Date.now();
    await db.from(table).update({state:'failed'}).eq('owner_id',owner).eq('state','processing').lt('created_at',new Date(now-180000).toISOString());
    const {count,error:countError}=await db.from(table).select('id',{count:'exact',head:true}).eq('owner_id',owner);
    if(countError) return fail('storage',500);
    if((count??0)>=100 && action!=='retry') return fail('limit',409);
    const start=action==='retry'
      ?update(id,{state:'processing',created_at:new Date(now).toISOString()}).eq('state','failed')
      :db.from(table).insert({owner_id:owner,kind:generation?'generation':'source',state:'processing',
        file_hash:hash,source_ids:change?[id]:generation?input.ids:[]});
    const {data:job,error}=await start.select('id').single();
    if(!job) return fail(error?.code==='23505'?'busy':'storage',409);
    pending=job.id;
    if(file && (await bucket.upload(path(pending),file,{contentType:'application/pdf'})).error) {
      await db.from(table).delete().eq('owner_id',owner).eq('id',pending);
      return fail('storage',500);
    }
    const url=generation?null:(await bucket.createSignedUrl(path(pending),120)).data?.signedUrl;
    if(!generation&&!url) throw Error('storage');
    let content:Paper|undefined;
    if(!spec) {
      const original=file??(await bucket.download(path(pending))).data;
      if(!original) throw Error('storage');
      const pages=await scanPages(original);
      const context={schoolClass:target,classes:classes.flat()};
      const detect=(v:Paper)=>paper({...v,schoolClass:classes.flat().includes(v.schoolClass??'')?v.schoolClass:target});
      if(!pages.length) {
        content=detect(await workflow({action:'ingest',url,...context}));
      } else {
        const payload={...context,pages:await visionPages(pages)};
        const draft=await workflow({action:'photo',...payload},65000);
        content=detect({...draft,schoolClass:target});
        content.scan=photoInfo(draft.exercises,pages.length,false);
        try {
          const checked=await workflow({action:'photoCheck',...payload,transcription:draft},50000);
          const printed=draft.classPrinted===true&&checked.classPrinted===true&&draft.schoolClass===checked.schoolClass;
          const verified=detect({...checked,schoolClass:printed?checked.schoolClass:target});
          // Keep the first reading if the second silently loses an exercise or an answer.
          if(verified.exercises.length===content.exercises.length &&
             content.exercises.every((e,i)=>!e.answer||verified.exercises[i].answer)) {
            content={...verified,scan:photoInfo(checked.exercises,pages.length,true)};
          }
        } catch { /* The teacher can still compare the first reading to every page. */ }
      }
    }
    else {
      if(spec.slots) {
        spec.instructions='Respecte exactement plan.slots dans l’ordre. Pour chaque exercice, copie chapter et points à l’identique, applique level et rédige un exercice indépendant avec son corrigé. '+spec.instructions;
      }
      const guidedPlan={...spec,curriculum:curriculumFor(spec)};
      const deadline=Date.now()+122000;
      const remaining=()=>Math.min(75000,Math.max(1,deadline-Date.now()));
      const unindexed=change?null:await db.from(table).select('id').eq('owner_id',owner)
        .in('id',input.ids).is('embeddings',null);
      if(unindexed?.error) throw Error('originality');
      const extra=sources.flatMap((source,i)=>change||unindexed?.data?.some(r=>r.id===input.ids[i])?source.exercises:[]);
      // Only replay read-only operations. Keep the same draft and processing row.
      async function stage<T>(name:string,run:()=>Promise<T>):Promise<T> {
        for(let retry=0;;retry++) {
          if(remaining()<1000) throw Error('unavailable');
          try { return await run(); }
          catch(err) {
            const permanent=err instanceof Error&&['configuration','workflow'].includes(err.message);
            const again=!permanent&&!retry&&remaining()>7000;
            console.warn('teacher generation',{stage:name,retry:again,remainingMs:deadline-Date.now()});
            if(!again) throw Error('unavailable');
            await new Promise(resolve=>setTimeout(resolve,600+Math.random()*400));
          }
        }
      }
      const checks={
        embed:(texts:string[])=>stage('embed',()=>embed(texts,Math.min(15000,remaining()))),
        nearest:(vector:number[])=>stage('matches',async()=>{
          const {data,error}=await db.rpc('teacher_matches',{p_owner:owner,p_query:vector})
            .abortSignal(AbortSignal.timeout(Math.min(8000,remaining())));
          if(error||!data) throw Error('originality');
          return data;
        }),
        compare:(pairs:string[][])=>stage('originality',async()=>{
          const {duplicates}=await workflow({action:'originality',pairs},Math.min(25000,remaining()));
          if(!Array.isArray(duplicates)||duplicates.length!==pairs.length||duplicates.some(x=>typeof x!=='boolean'))
            throw Error('originality');
          return duplicates;
        })
      };
      let reason='';
      for(let attempt=0;attempt<2&&!content;attempt++) {
        if(remaining()<15000) break;
        try {
          const output=await stage('generate',()=>workflow({action:'generate',plan:guidedPlan,sources,style,reason},remaining()));
          const draft=validateGeneration(output,spec,sources);
          const verdict=await stage('review',async()=>{
            const result=await workflow({action:'review',plan:guidedPlan,draft},remaining());
            if(typeof result?.approved!=='boolean'&&!result?.corrected) throw Error('verdict');
            return result;
          });
          if(verdict.approved===true) content=draft;
          else if(verdict.corrected) content=validateGeneration(verdict.corrected,spec,sources);
          else reason='math';
          if(content) {
            try { await checkOriginality(content,spec.mode,library,extra,checks); }
            catch(err) {
              if(err instanceof Error&&err.message==='duplicate') throw err;
              throw Error('originality');
            }
            if(change) content=change.merge(content);
          }
        } catch(err) {
          content=undefined;
          if(err instanceof Error&&['originality','unavailable'].includes(err.message)) throw err;
          reason=err instanceof Error&&['duplicate','structure'].includes(err.message)?err.message:'invalid';
        }
      }
      if(!content) {
        console.warn('teacher generation rejected',{reason,remainingMs:deadline-Date.now()});
        throw Error(reason==='duplicate'?'similar':'review');
      }
    }
    const saved=await update(pending,{content,state:'review'}).eq('state','processing').select('id').single();
    if(saved.error) throw Error('storage');
    return reply({id:pending});
  } catch (err) {
    if(err instanceof Error&&err.message==='configuration') return fail('configuration',503);
    if(pending) await update(pending,{state:'failed'}).eq('state','processing');
    if(err instanceof Error&&['originality','similar','unavailable'].includes(err.message)) return fail(err.message,502);
    if(err instanceof Error&&err.message==='review') return fail('review',502);
    return fail(pending?'processing':'invalid',pending?502:400);
  }
});
