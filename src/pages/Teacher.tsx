import { useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, FileText, Upload, Printer, Trash2, Plus, BookOpen, LoaderCircle, Lock, LockOpen, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useProfile } from '@/hooks/useProfile';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import Mark from '@/components/Mark';
import { latex, word } from '@/lib/teacherExport';
import { classes, defaultClass, classLabel, modes, formats, levels, maxBytes, type Paper, type Plan, type Slot } from '../../supabase/functions/_shared/teacher.ts';
import { useTemplates, TemplateEditor, PrintablePaper } from './TeacherTemplate';
import { estimatePaper, timeBudget } from '@/lib/teacherEstimate';
import { EstimatePanel } from './TeacherEstimate';
import { TeacherPhotos } from './TeacherPhotos';
import { PhotoReview } from './PhotoReview';
import { uncertain, partialScan } from '../../supabase/functions/_shared/photoPages.ts';
import './teacher.css';

type Row = {
  id: string; kind: 'source'|'generation'; state: 'review'|'processing'|'failed'|'ready';
  content: Paper|null; created_at:string;
};
const states={review:'À vérifier', processing:'Analyse en cours', failed:'Échec', ready:'Prêt'};
const errors:Record<string,string>={
  uncertain:'Complétez les énoncés et remplacez les passages incertains et confirmez la lecture des photos.',
  similar:'Les exercices restent trop proches de votre bibliothèque. Changez les consignes ou choisissez Variante pour un groupe B.',
  originality:'Vérification de l’originalité indisponible. Réessayez dans un instant.',
  unavailable:'Service de création temporairement indisponible. Vos paramètres sont conservés sur cette page.',
  review:'La vérification mathématique a échoué. Essayez avec moins d’exercices.',
  configuration:'Le service professeur n’est pas encore configuré.',
  size:'Choisissez un PDF ou des photos de 5 Mo maximum au total.',duplicate:'Ce fichier est déjà dans votre bibliothèque.',
  busy:'Une analyse est en cours. Patientez avant de réessayer.',limit:'Limite de 100 documents atteinte.',
  context:'Sélection trop longue. Choisissez moins de documents.',
  processing:'Document incomplet ou illisible. Réessayez avec moins de pages ou une photo plus nette.',
  invalid:'Vérifiez le titre, les chapitres, les questions et le barème.',
};
const initial:Plan={schoolClass:defaultClass,mode:modes[1],preserve:false,format:formats[0],term:1,minutes:60,level:'Type Bac',count:3,instructions:''};

export default function Teacher() {
  const { user }=useAuth();
  const { profile, loading, error }=useProfile(user?.id);
  if(loading||error) return <p className="p-8">{error||'Chargement…'}</p>;
  if(profile?.role!=='prof') return <Navigate to="/" replace />;
  return <Library key={profile.id} owner={profile.id}/>;
}

function Library({owner}:{owner:string}) {
  const [busy,setBusy]=useState('');
  const [selected,select]=useState<string[]>([]);
  const [matches,setMatches]=useState<{document_id:string;exercise_no:number}[]>([]);
  const [onlyClass,filterClass]=useState(false);
  const [search,setSearch]=useState('');
  const [plan,configure]=useState(initial);
  const [draft,edit]=useState<{id:string;paper:Paper}|null>(null);
  const library=useQuery({
    queryKey:['teacher',owner],
    queryFn:async()=>{
      const {data,error}=await supabase.from('teacher_documents')
        .select('id,kind,state,content,created_at').eq('owner_id',owner).order('created_at',{ascending:false});
      if(error) throw error;
      return data as Row[];
    },
    refetchInterval:q=>q.state.data?.some(r=>r.state==='processing')?5000:false
  });
  const rows=library.data??[];
  const model=selected.length===1?rows.find(r=>r.id===selected[0])?.content:null;
  const preserve=!!plan.preserve && !!model && model.exercises.length<=8;
  const count=preserve?model.exercises.length:plan.count;
  const [custom,setCustom]=useState(false);
  const [edits,updateSlots]=useState<Partial<Slot>[]>([]);
  const slots=Array.from({length:Math.min(8,count)},(_,i)=>{
    const example=model?.exercises[i];
    return {chapter:example?.chapter??'',level:example?.level==='Type Bac'&&!(plan.schoolClass??defaultClass).startsWith('4')?plan.level:example?.level??plan.level,
      points:plan.format==='Série'?(example?.points??0):Math.floor(20/count)+(i<20%count?1:0),...edits[i]};
  });
  const total=slots.reduce((sum,e)=>sum+e.points,0);
  const budget=timeBudget(slots,plan.minutes);
  const invalidMarks=custom&&plan.format!=='Série'&&(total!==20||slots.some(e=>!e.points));
  const target=plan.schoolClass??defaultClass;
  const availableLevels=target.startsWith('4')?levels:levels.filter(x=>x!=='Type Bac');
  const filtered=rows.filter(r=>!onlyClass||!r.content||(r.content.schoolClass??defaultClass)===target)
    .filter(r=>[r.content?.title,classLabel(r.content?.schoolClass),r.content?.format,...(r.content?.exercises.map(e=>e.chapter)??[])]
    .join(' ').toLowerCase().includes(search.toLowerCase()));
  async function run(body:FormData|Record<string,unknown>,label:string) {
    if(busy) return;
    setBusy(label);
    try {
      const {data,error}=await supabase.functions.invoke('teacher',{body});
      if(error) {
        const info=await error.context?.json?.().catch(()=>null);
        throw Error(errors[info?.error]||'Service indisponible. Réessayez plus tard.');
      }
      if(data.matches) {
        filterClass(false);
        setMatches(data.matches);
        select(data.matches.map((m:{document_id:string})=>m.document_id));
        setSearch('');
        if(!data.matches.length) toast.info('Aucun document indexé. Validez un PDF importé.');
        return;
      }
      if(data.url) { window.location.assign(data.url); return; }
      if(!(body instanceof FormData)&&body.action==='save') {
        if(draft?.paper.scan) {
          select([draft.id]);
          const schoolClass=draft.paper.schoolClass??target;
          configure({...plan,schoolClass,level:!schoolClass.startsWith('4')&&plan.level==='Type Bac'?'Moyen':plan.level});
          setSearch('');
        }
        edit(null);
        setMatches([]);
        if(data.indexed===false) toast.warning('Document enregistré sans indexation. Enregistrez à nouveau pour relancer l’indexation.');
        else toast.success(draft?.paper.scan?'Document enregistré et sélectionné pour la création.':'Document enregistré.');
      } else if(!(body instanceof FormData)&&body.action==='delete') {
        select(selected.filter(x=>x!==body.id));
        setMatches(matches.filter(m=>m.document_id!==body.id));
      } else {
        const result=await library.refetch();
        const item=result.data?.find(r=>r.id===data.id);
        if(item?.content) { edit({id:item.id,paper:item.content}); window.scrollTo(0,0); }
      }
    } catch(e) { toast.error(e instanceof Error?e.message:'Erreur'); }
    finally { setBusy(''); void library.refetch(); }
  }
  function upload(file?:File,schoolClass=target) {
    if(!file) return;
    if(file.size>maxBytes||file.type!=='application/pdf') return toast.error(errors.size);
    const form=new FormData();
    form.append('file',file);
    form.append('schoolClass',schoolClass);
    void run(form,file.name==='photos.pdf'?'Lecture et vérification des photos…':'Analyse du PDF…');
  }
  if(draft) return <Editor upload={upload} id={draft.id} owner={owner} key={draft.id}
    replace={rows.some(r=>r.id===draft.id&&r.kind==='generation')?(content,target,instructions)=>
      run({action:'replace',id:draft.id,content,target,instructions,level:(content.schoolClass??defaultClass).startsWith('4')?'Type Bac':'Moyen'},'Création et vérification de la copie…'):undefined}
    initial={draft.paper} busy={busy} close={()=>edit(null)}
    save={(content,confirmed)=>run({action:'save',id:draft.id,content,confirmed},'Enregistrement…')}/>;
  return <main className="teacher mx-auto max-w-6xl px-5 pb-16 sm:px-10">
    <header className="flex items-center justify-between border-b py-5">
      <div className="flex items-center gap-3 font-bold"><Mark/>BacMath Prof</div>
      <Link to="/" className="flex items-center gap-2 text-sm text-primary"><ArrowLeft size={16}/>Discussions</Link>
    </header>
    <h1 className="mt-10 text-3xl font-bold tracking-tight">Ma bibliothèque</h1>
    <div className="mb-7 grid items-end gap-3 sm:grid-cols-[minmax(0,360px)_1fr]">
      <label>Classe cible<select disabled={!!busy} value={target} onChange={e=>{
        const schoolClass=e.target.value;
        configure({...plan,schoolClass,level:!schoolClass.startsWith('4')&&plan.level==='Type Bac'?'Moyen':plan.level});
        updateSlots([]);select([]);setMatches([]);
      }}><ClassOptions/></select></label>
      <p className="pb-2 text-sm text-slate-600">Cette classe guide la création et sert de référence si le document ne précise pas de classe.</p>
    </div>
    {busy&&<p role="status" className="mb-4 flex items-center gap-2 text-primary"><LoaderCircle className="animate-spin"/>{busy}</p>}
    <fieldset disabled={!!busy} className="grid min-w-0 gap-8 lg:grid-cols-[1fr_340px]">
      <section className="min-w-0">
        <TeacherPhotos submit={upload}/>
        <p className="mb-3 text-xs text-slate-600">Jusqu’à 4 photos par document. Vous pouvez masquer les noms en recadrant chaque page avant l’envoi.</p>
        <label className="upload flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-indigo-300 p-6 focus-within:ring-2"
          onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload(e.dataTransfer.files[0]);}}>
          <Upload className="text-primary"/>
          <span><strong>Importer un PDF</strong>
            <small className="mt-1 block text-slate-600">5 Mo maximum · 4 photos ou 1 PDF</small></span>
          <input className="sr-only" type="file" accept="application/pdf" onChange={e=>{upload(e.target.files?.[0]);e.target.value='';}}/>
        </label>
        <p className="my-3 text-xs leading-5 text-slate-600">Accès privé. L’analyse par IA transmet le document à OpenRouter et à ses prestataires. Retirez les données des élèves avant l’envoi.</p>
        <input type="search" aria-label="Rechercher" placeholder="Rechercher un titre ou un chapitre" value={search} onChange={e=>setSearch(e.target.value)}/>
        <label><input type="checkbox" className="mr-2 accent-indigo-600" checked={onlyClass} onChange={e=>{
          filterClass(e.target.checked);select([]);setMatches([]);
        }}/>Afficher uniquement cette classe</label>
        {library.isError?<p role="alert" className="py-6">Bibliothèque inaccessible. <button onClick={()=>library.refetch()} className="underline">Réessayer</button></p>
          :library.isLoading?<p className="py-5">Chargement…</p>:!filtered.length&&<div className="py-14 text-center text-slate-500">
            <BookOpen className="mx-auto mb-3"/>{rows.length?'Aucun résultat.':'Vos documents et leurs variantes apparaîtront ici.'}</div>}
        {filtered.map(r=>{
          const title=r.content?.title||'Document';
          const locked=r.state==='processing'&&Date.now()-Date.parse(r.created_at)<180000;
          return <article key={r.id} className="flex items-start gap-3 border-b py-5 text-sm">
            <input type="checkbox" className="mt-1 size-4 accent-indigo-600" checked={selected.includes(r.id)}
              disabled={r.state!=='ready'||(!selected.includes(r.id)&&selected.length>=3)}
              aria-label={'Choisir '+title} onChange={e=>{setMatches([]);select(e.target.checked?[...selected,r.id]:selected.filter(x=>x!==r.id));}}/>
            <div className="min-w-0 flex-1"><strong>{title}</strong>
              {r.content&&<p className="mt-1 text-xs text-primary">{classLabel(r.content.schoolClass)}</p>}
              <p className="my-1 text-xs text-slate-600">{new Date(r.created_at).toLocaleString('fr-TN',{dateStyle:'short',timeStyle:'short'})} · {r.kind==='source'?'Import':'Création'} · {!locked&&r.state==='processing'?'Interrompu':states[r.state]} {r.content&&'· '+r.content.exercises.length+' ex. · T'+r.content.term}</p>
              <div className="flex flex-wrap gap-4 text-primary">
                {r.content&&<button className="py-2 font-semibold" onClick={()=>{edit({id:r.id,paper:r.content!});window.scrollTo(0,0);}}>{r.state==='review'?'Vérifier':'Modifier / Imprimer'}</button>}
                {r.kind==='source'&&<button className="py-2" onClick={()=>run({action:'open',id:r.id},'Ouverture…')}>PDF original</button>}
                {!locked&&!r.content&&r.kind==='source'&&<button onClick={()=>run({action:'retry',id:r.id,schoolClass:target},'Analyse…')}>Réessayer</button>}
              </div>
            </div>
            <Button variant="ghost" size="icon" aria-label={'Supprimer '+title} disabled={locked}
              onClick={()=>{if(confirm('Supprimer définitivement « '+title+' » ?')) void run({action:'delete',id:r.id},'Suppression…');}}><Trash2/></Button>
          </article>;
        })}
      </section>
      <form className="self-start rounded-2xl border bg-white p-6 shadow-soft" onSubmit={e=>{e.preventDefault();void run({action:'generate',ids:selected,plan:{...plan,count,preserve,slots:custom?slots:undefined}},'Création et vérification mathématique…');}}>
        <h2 className="flex items-center gap-2 text-lg font-bold"><FileText size={19}/>Créer un document</h2>
        <p className="my-3 text-sm text-slate-600">Cochez 1 à 3 documents vérifiés pour inspirer le nouveau sujet.</p>
        <p className="text-sm font-semibold text-primary">{classLabel(target)}</p>
        {rows.some(r=>selected.includes(r.id)&&(r.content?.schoolClass??defaultClass)!==target)&&
          <p className="mt-2 text-xs text-amber-800">Une source est d’une autre classe. Vérifiez les prérequis et les chapitres avant de distribuer le sujet.</p>}
        <label>Mode de création<select value={plan.mode} onChange={e=>configure({...plan,mode:e.target.value})}>
          {modes.map(x=><option key={x}>{x}</option>)}
        </select></label>
        <p className="mt-2 text-xs text-slate-600">{plan.mode===modes[0]?'Même démarche, nouvelles données pour un groupe B.':plan.mode===modes[2]?'Nouvelles situations à partir des thèmes du document.':'Même style pédagogique, raisonnements différents.'}</p>
        <label><input type="checkbox" className="mr-2 accent-indigo-600" disabled={!model||model.exercises.length>8}
          checked={preserve} onChange={e=>configure({...plan,preserve:e.target.checked,...(e.target.checked&&model?{format:model.format==='Corrigé'?'Série':model.format,term:model.term,minutes:model.minutes}:{})})}/>
          Reprendre la structure</label>
        <p className="mt-1 text-xs text-slate-600">Une source de 8 exercices maximum. Conserve le nombre et la numérotation des questions.</p>
        <Settings value={plan} update={v=>configure({...plan,...v})} generating/>
        <label>Niveau<select value={plan.level} onChange={e=>configure({...plan,level:e.target.value})}>{availableLevels.map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Exercices<input type="number" min={1} max={8} disabled={preserve} value={count||''} required onChange={e=>configure({...plan,count:+e.target.value})}/></label>
        <label><input type="checkbox" className="mr-2 accent-indigo-600" checked={custom}
          onChange={e=>setCustom(e.target.checked)}/>Définir le plan par exercice</label>
        {custom&&<div className="mt-3 rounded-xl border bg-slate-50 p-3">
          {slots.map((slot,i)=>{
            function adjust(patch:Partial<Slot>) {
              updateSlots(prev=>{const next=[...prev];next[i]={...next[i],...patch};return next;});
            }
            return <fieldset key={i} className="mb-4 border-b pb-4">
              <legend className="text-sm font-bold">Exercice {i+1}
                {plan.minutes>0&&!invalidMarks&&<span className="font-normal text-slate-600"> · {budget[i]} min prévues</span>}
              </legend>
              <input required maxLength={120} aria-label={'Chapitre '+(i+1)} placeholder="Chapitre" value={slot.chapter}
                onChange={e=>adjust({chapter:e.target.value})}/>
              <div className="grid grid-cols-[1fr_78px] gap-2">
                <select aria-label={'Niveau '+(i+1)} value={slot.level} onChange={e=>adjust({level:e.target.value})}>
                  {availableLevels.map(x=><option key={x}>{x}</option>)}
                </select>
                <div className="relative"><input style={{paddingRight:28,appearance:"textfield"}} required aria-label={'Points '+(i+1)} type="number" min={plan.format==='Série'?0:0.25}
                  step="0.25" max={20} value={slot.points} onChange={e=>adjust({points:+e.target.value})}/><span className="pointer-events-none absolute right-2 top-5 text-xs text-slate-500">pts</span></div>
              </div>
            </fieldset>;
          })}
          {plan.minutes>0&&!invalidMarks&&<p className="mb-2 text-xs text-slate-600">Temps réparti selon les niveaux visés et le barème disponible. Les énoncés seront évalués après génération.</p>}
          <p role="status" className={invalidMarks?'text-sm text-red-700':'text-sm font-bold'}>
            Total · {total} pts {invalidMarks?'— ajustez le barème sur 20.':''}
          </p>
          <button type="button" className="mt-2 text-xs text-primary" onClick={()=>updateSlots([])}>Réinitialiser le plan</button>
        </div>}
        <label>Consignes<textarea rows={3} maxLength={600} placeholder="Groupe B, même difficulté, nouvelles données…" value={plan.instructions} onChange={e=>{setMatches([]);configure({...plan,instructions:e.target.value});}}/></label>
        <Button type="button" className="mt-3 w-full" variant="outline"
          disabled={!plan.instructions.trim()||!rows.some(r=>r.kind==='source'&&r.state==='ready')}
          onClick={()=>run({action:'suggest',query:plan.instructions},'Recherche dans vos exercices…')}>Trouver des sources similaires</Button>
        <p className="mt-2 text-xs text-slate-600">Les suggestions remplacent la sélection à partir de vos consignes. Vérifiez les sources avant de générer.</p>
        {matches.map(m=><p key={m.document_id} className="mt-2 text-xs font-semibold">{rows.find(r=>r.id===m.document_id)?.content?.title} · Ex. {m.exercise_no}</p>)}
        <Button className="mt-5 w-full" disabled={!selected.length||invalidMarks}>{selected.length ? 'Générer à partir de '+selected.length+(selected.length===1?' source':' sources') : 'Choisir une source'}</Button>
      </form>
    </fieldset>
  </main>;
}

function ClassOptions() {
  return <>{classes.map((group,i)=><optgroup key={i} label={['Première','Deuxième','Troisième','Baccalauréat'][i]}>
    {group.map(value=><option key={value} value={value}>{classLabel(value)}</option>)}
  </optgroup>)}</>;
}

type Meta=Pick<Paper,'schoolClass'|'term'|'format'|'minutes'>;
function Settings({value,update,generating=false}:{value:Meta;update:(v:Partial<Meta>)=>void;generating?:boolean}) {
  return <>
    {!generating&&<label>Classe<select value={value.schoolClass??defaultClass} onChange={e=>update({schoolClass:e.target.value})}><ClassOptions/></select></label>}
    <label>Document<select value={value.format} onChange={e=>update({format:e.target.value})}>
      {formats.filter(x=>!generating||x!=='Corrigé').map(x=><option key={x}>{x}</option>)}
    </select></label>
    <div className="grid grid-cols-2 gap-3">
      <label>Trimestre<select value={value.term} onChange={e=>update({term:+e.target.value})}>{[1,2,3].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Durée (min)<input type="number" min={0} max={300} value={value.minutes} onChange={e=>update({minutes:+e.target.value})}/></label>
    </div>
  </>;
}

function Editor({initial,upload,busy,close,save,replace,owner,id}:{upload:(file:File,schoolClass?:string)=>void;id:string;owner:string;replace?:(doc:Paper,target:number|'unlocked',instructions:string)=>void;initial:Paper;busy:string;close:()=>void;save:(v:Paper,confirmed:boolean)=>void}) {
  const [doc,setDoc]=useState(initial);
  const [confirmed,confirmScan]=useState(false);
  function set(next:Paper) {
    if(next.exercises!==doc.exercises) confirmScan(false);
    setDoc(next);
  }
  const unresolved=!!initial.scan&&doc.exercises.some(e=>!e.question.trim()||uncertain.test(e.question)||uncertain.test(e.answer));
  const printed=doc.scan?.printed;
  const partial=partialScan(doc.scan);
  function openReading(i:number) {
    requestAnimationFrame(()=>{
      document.getElementById('scan-tab-'+i)?.click();
      document.getElementById('photos')?.scrollIntoView();
    });
  }
  const needsReview=!!initial.scan&&(!confirmed||unresolved);
  const bac=(doc.schoolClass??defaultClass).startsWith('4');
  const [answers,show]=useState(false);
  const templates=useTemplates(owner);
  const {name:_name,...template}=templates.current;
  const [exporting,setExporting]=useState(false);
  const [solving,setSolving]=useState(false);
  const missing=doc.exercises.filter(e=>!e.answer.trim()).length;
  async function solveMissing() {
    setSolving(true);
    try {
      const {data,error}=await supabase.functions.invoke('teacher',{body:{action:'photoAnswers',id,confirmed,content:doc}});
      if(error||data?.answers?.length!==missing)throw Error();
      let i=0;
      set({...doc,exercises:doc.exercises.map(e=>e.answer.trim()?e:{...e,answer:data.answers[i++]})});
      toast.success('Corrigés proposés par IA. Relisez-les avant de confirmer.');
    } catch {toast.error('Corrigé indisponible. Vérifiez les données et les figures.');}
    finally {setSolving(false);}
  }
  async function download(ext:'pdf'|'tex'|'docx') {
    setExporting(true);
    try {
      let file:Blob;
      if(ext==='pdf') {
        const content={...doc,exercises:doc.exercises.map(e=>answers?e:{...e,answer:''})};
        const {data,error}=await supabase.functions.invoke('teacher',{body:{action:'pdf',answers,template,content}});
        if(error||!data?.pdf) {
          const info=await error?.context?.json?.().catch(()=>null);
          if(info?.error==='compile'||info?.error==='processing'||!error?.context) {
            toast.info('Compilation indisponible. Choisissez « Enregistrer au format PDF » dans la fenêtre d’impression.');
            print();
            return;
          }
          throw Error();
        }
        file=new Blob([Uint8Array.from(atob(data.pdf),s=>s.charCodeAt(0))],{type:'application/pdf'});
      } else file=ext==='tex'?new Blob([latex(doc,template,answers)],{type:'text/plain;charset=utf-8'}):word(doc,template,answers);
      const a=document.createElement('a');
      a.href=URL.createObjectURL(file);
      a.download=(answers?'Corrigé - ':'')+doc.title.replace(/[^\p{L}\p{N} ._-]/gu,'-')+'.'+ext;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    } catch { toast.error('Export impossible. Vérifiez les champs ou utilisez l’impression.'); }
    finally { setExporting(false); }
  }
  const [instructions,setInstructions]=useState('');
  const unlocked=doc.exercises.filter(e=>!e.locked).length;
  const estimate=estimatePaper(doc.exercises,bac);
  const total=doc.exercises.reduce((n,e)=>n+e.points,0);
  function regenerate(target:number|'unlocked') {
    if(!replace) return;
    if(doc.exercises.some(e=>!e.chapter.trim()||!e.question.trim())) {
      toast.error('Complétez chaque chapitre et énoncé.');return;
    }
    replace(doc,target,instructions);
  }
  function print() {
    requestAnimationFrame(()=>requestAnimationFrame(()=>window.print()));
  }
  return <main className="teacher mx-auto max-w-3xl p-5">
    <form className="print:hidden" onSubmit={e=>{e.preventDefault();if(!needsReview)save(doc,confirmed);}}>
      <fieldset disabled={!!busy||exporting||templates.loading||solving}>
        <div className="flex items-center justify-between">
          <Button variant="ghost" type="button" onClick={()=>{if(doc===initial||confirm('Quitter sans enregistrer ?')) close();}}><ArrowLeft/>Bibliothèque</Button>
          <Button disabled={needsReview}>{busy||'Valider et enregistrer'}</Button>
        </div>
        <h1 className="mb-2 mt-6 text-2xl font-bold">Vérifier le document</h1>
        <p className="text-sm text-slate-600">Relisez les formules, les données et le corrigé avant de distribuer ce document.</p>
        {doc.scan&&<PhotoReview append={file=>{
          if(doc===initial||confirm('Relire les photos sans conserver les modifications non enregistrées ?'))upload(file,doc.schoolClass);
        }} scan={doc.scan} id={id} exercises={doc.exercises}
          change={(i,key,value)=>set({...doc,exercises:doc.exercises.map((e,j)=>i===j?{...e,[key]:value}:e)})}/>}
        {printed&&<div className="text-sm text-slate-700">
          {!!printed.defaults.length&&<p>À confirmer · {printed.defaults.join(', ')}</p>}
          {!!printed.conflicts.length&&<p className="font-semibold text-amber-800">Lectures différentes · {printed.conflicts.join(', ')}</p>}
        </div>}
        <label>Titre<input required maxLength={160} value={doc.title} onChange={e=>set({...doc,title:e.target.value})}/></label>
        <Settings value={doc} update={v=>set({...doc,...v,exercises:v.schoolClass&&!v.schoolClass.startsWith('4')?
          doc.exercises.map(e=>e.level==='Type Bac'?{...e,level:'Moyen'}:e):doc.exercises})}/>
        {doc.format!=='Corrigé'&&<EstimatePanel partial={partial} estimate={estimate} minutes={doc.minutes}
          apply={()=>set({...doc,minutes:estimate.suggested})}/>}
        <div className="mt-6 flex justify-between font-bold"><h2>Exercices</h2><span>Total · {total} pts</span></div>
        {replace&&<div className="mt-4 rounded-xl bg-indigo-50 p-4 text-sm">
          <strong>Préparer une autre version</strong>
          <p className="mt-1 text-slate-600">Verrouillez les exercices à garder. La nouvelle version sera enregistrée séparément avec le même barème.</p>
          <label>Consignes pour la nouvelle version<input value={instructions} maxLength={600} placeholder="Éviter les questions de cours"
            onChange={e=>setInstructions(e.target.value)}/></label>
          <Button type="button" className="mt-3 max-w-full" disabled={!unlocked||unlocked>8} onClick={()=>regenerate('unlocked')}>
            <RefreshCw/>Refaire les exercices libres ({unlocked})
          </Button>
          {unlocked>8&&<p>Choisissez au maximum 8 exercices à refaire.</p>}
          {busy&&<p role="status" className="mt-2">{busy}</p>}
        </div>}
        {doc.exercises.map((item,i)=>{
          const effort=estimate.items[i];
          function change(key:keyof typeof item,value:string|number|boolean) {
            set({...doc,exercises:doc.exercises.map((x,j)=>i===j?{...x,[key]:value}:x)});
          }
          return <section key={i} className="my-4 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between"><strong>Exercice {i+1}</strong>
              {replace&&<Button type="button" aria-pressed={!!item.locked} variant={item.locked?'secondary':'ghost'} onClick={()=>change('locked',!item.locked)}>
                {item.locked?<Lock/>:<LockOpen/>}{item.locked?'Verrouillé':'Verrouiller'}
              </Button>}
              <Button type="button" variant="ghost" size="icon" aria-label="Retirer cet exercice" disabled={item.locked||doc.exercises.length===1}
                onClick={()=>set({...doc,scan:doc.scan&&{...doc.scan,locations:doc.scan.locations.filter((_,j)=>i!==j)},exercises:doc.exercises.filter((_,j)=>i!==j)})}><Trash2/></Button></div>
            {effort&&doc.format!=='Corrigé'&&<p className="mt-1 text-sm text-slate-600">
              Estimation · {effort.minutes} min · {effort.level} · {effort.steps} étape{effort.steps>1?'s':''}
              {effort.proofs>0&&(' · '+effort.proofs+' justification'+(effort.proofs>1?'s':''))}
            </p>}
            <fieldset disabled={item.locked}>
            <div className="grid grid-cols-[1fr_90px] gap-4">
              <label>Chapitre<input required maxLength={120} value={item.chapter} onChange={e=>change('chapter',e.target.value)}/></label>
              <label>Points<input type="number" min={0} max={20} step={0.25} value={item.points} onChange={e=>change('points',+e.target.value)}/></label>
            </div>
            {initial.scan?<button type="button" className="mt-3 py-2 font-semibold text-primary underline" onClick={()=>openReading(i)}>
              Voir et modifier l’énoncé et le corrigé
            </button>:<>
            <label>Énoncé<textarea id={'question-'+i} required rows={6} maxLength={6000} value={item.question} onChange={e=>change('question',e.target.value)}/></label>
            <label>Corrigé<textarea rows={5} maxLength={8000} value={item.answer} onChange={e=>change('answer',e.target.value)}/></label>
            </>}
            {replace&&<div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="flex-1">Niveau visé<select value={item.level??(bac?'Type Bac':'Moyen')} onChange={e=>change('level',e.target.value)}>
                {levels.filter(x=>bac||x!=='Type Bac').map(x=><option key={x}>{x}</option>)}
              </select></label>
              <Button type="button" variant="outline" onClick={()=>regenerate(i)}><RefreshCw/>Refaire cet exercice</Button>
            </div>}
            </fieldset>
          </section>;
        })}
        <Button type="button" variant="outline" disabled={doc.exercises.length>=30}
          onClick={()=>{
            set({...doc,scan:doc.scan&&{...doc.scan,locations:[...doc.scan.locations,{page:1,zone:[0,0,100,100]}]},exercises:[...doc.exercises,{chapter:'',points:0,question:'',answer:''}]});
            if(doc.scan)openReading(doc.exercises.length);
          }}><Plus/>Ajouter un exercice</Button>
        {initial.scan&&<div id="validation-photo" className="my-4 border-t">
          {unresolved&&<p role="alert" className="mt-3 text-sm text-amber-800">Complétez les énoncés et remplacez les passages surlignés, y compris les crochets ⟦ ⟧.</p>}
          <label><input type="checkbox" checked={confirmed} disabled={unresolved} onChange={e=>confirmScan(e.target.checked)}/> J’ai comparé la transcription aux photos{partial?' et je souhaite conserver cet extrait':''}.</label>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={needsReview}>Valider et utiliser comme source</Button>
            {missing>0&&missing<=8&&<Button type="button" variant="outline" disabled={needsReview} onClick={solveMissing}>
              {solving?'Résolution et vérification…':'Compléter les corrigés par IA ('+missing+')'}
            </Button>}
          </div>
        </div>}
        <TemplateEditor templates={templates} doc={doc} answers={answers}/>
        <label>Contenu à exporter<select value={answers?'answer':'question'} onChange={e=>show(e.target.value==='answer')}>
          <option value="question">Sujet seul</option><option value="answer">Corrigé seul</option>
        </select></label>
        <p className="mt-2 text-xs text-slate-600">Le PDF est composé par FormaTeX avec l’en-tête et le logo. Pour garder ces données sur votre appareil, choisissez Imprimer ou Word.</p>
        {answers&&doc.exercises.some(e=>!e.answer.trim())&&<p role="alert">Complétez chaque réponse avant l’export du corrigé.</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          {(['pdf','tex','docx'] as const).map(ext=><Button key={ext} type="button" variant={ext==='pdf'?'default':'outline'}
            disabled={needsReview||(answers&&doc.exercises.some(e=>!e.answer.trim()))} onClick={()=>download(ext)}>
            {ext==='pdf'?(exporting?'Préparation…':'PDF'):ext==='tex'?'LaTeX':'Word'}</Button>)}
          <Button type="button" variant="outline" onClick={print} disabled={needsReview||(answers&&doc.exercises.some(e=>!e.answer.trim()))}><Printer/>Imprimer</Button>
          <Button disabled={needsReview} className="ml-auto">{busy||'Enregistrer'}</Button>
        </div>
      </fieldset>
    </form>
    <PrintablePaper doc={doc} answers={answers} template={template}/>
  </main>;
}
