import { useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, FileText, Upload, Printer, Trash2, Plus, BookOpen, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useProfile } from '@/hooks/useProfile';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import Mark from '@/components/Mark';
import { formats, levels, maxBytes, type Paper, type Plan } from '../../supabase/functions/_shared/teacher.ts';
import './teacher.css';

type Row = {
  id: string; kind: 'source'|'generation'; state: 'review'|'processing'|'failed'|'ready';
  content: Paper|null; created_at:string;
};
const states={review:'À vérifier', processing:'Analyse en cours', failed:'Échec', ready:'Prêt'};
const errors:Record<string,string>={
  configuration:'Le service professeur n’est pas encore configuré.',
  size:'Choisissez un PDF de 5 Mo maximum.',duplicate:'Ce fichier est déjà dans votre bibliothèque.',
  busy:'Une analyse est en cours. Patientez avant de réessayer.',limit:'Limite de 100 documents atteinte.',
  context:'Sélection trop longue. Choisissez moins de documents.',
  processing:'Document incomplet ou illisible. Réessayez avec un PDF plus court.',
  invalid:'Vérifiez le titre, les chapitres, les questions et le barème.',
};
const initial:Plan={format:formats[0],term:1,minutes:60,level:'Type Bac',count:3,instructions:''};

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
  const filtered=rows.filter(r=>[r.content?.title,r.content?.format,...(r.content?.exercises.map(e=>e.chapter)??[])]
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
        setMatches(data.matches);
        select(data.matches.map((m:{document_id:string})=>m.document_id));
        setSearch('');
        if(!data.matches.length) toast.info('Aucun document indexé. Validez un PDF importé.');
        return;
      }
      if(data.url) { window.location.assign(data.url); return; }
      if(!(body instanceof FormData)&&body.action==='save') {
        edit(null);
        setMatches([]);
        if(data.indexed===false) toast.warning('Document enregistré sans indexation. Enregistrez à nouveau pour relancer l’indexation.');
        else toast.success('Document enregistré.');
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
  function upload(file?:File) {
    if(!file) return;
    if(file.size>maxBytes||file.type!=='application/pdf') return toast.error(errors.size);
    const form=new FormData();
    form.append('file',file);
    void run(form,'Analyse du PDF…');
  }
  if(draft) return <Editor initial={draft.paper} busy={busy} close={()=>edit(null)}
    save={content=>run({action:'save',id:draft.id,content},'Enregistrement…')}/>;
  return <main className="teacher mx-auto max-w-6xl px-5 pb-16 sm:px-10">
    <header className="flex items-center justify-between border-b py-5">
      <div className="flex items-center gap-3 font-bold"><Mark/>BacMath Prof</div>
      <Link to="/" className="flex items-center gap-2 text-sm text-primary"><ArrowLeft size={16}/>Discussions</Link>
    </header>
    <h1 className="mt-10 text-3xl font-bold tracking-tight">Ma bibliothèque</h1>
    <p className="mb-7 mt-2 text-sm text-slate-600">4ᵉ Sciences expérimentales · Mathématiques</p>
    {busy&&<p role="status" className="mb-4 flex items-center gap-2 text-primary"><LoaderCircle className="animate-spin"/>{busy}</p>}
    <fieldset disabled={!!busy} className="grid min-w-0 gap-8 lg:grid-cols-[1fr_340px]">
      <section className="min-w-0">
        <label className="upload flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-indigo-300 p-6 focus-within:ring-2"
          onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload(e.dataTransfer.files[0]);}}>
          <Upload className="text-primary"/>
          <span><strong>Importer un devoir ou une série</strong>
            <small className="mt-1 block text-slate-600">PDF numérique · 5 Mo maximum</small></span>
          <input className="sr-only" type="file" accept="application/pdf" onChange={e=>{upload(e.target.files?.[0]);e.target.value='';}}/>
        </label>
        <p className="my-3 text-xs leading-5 text-slate-600">Accès privé. L’analyse par IA transmet le document à OpenRouter et à ses prestataires. Retirez les données des élèves avant l’envoi.</p>
        <input type="search" aria-label="Rechercher" placeholder="Rechercher un titre ou un chapitre" value={search} onChange={e=>setSearch(e.target.value)}/>
        {library.isError?<p role="alert" className="py-6">Bibliothèque inaccessible. <button onClick={()=>library.refetch()} className="underline">Réessayer</button></p>
          :library.isLoading?<p className="py-5">Chargement…</p>:!filtered.length&&<div className="py-14 text-center text-slate-500">
            <BookOpen className="mx-auto mb-3"/>{rows.length?'Aucun résultat.':'Vos documents et leurs variantes apparaîtront ici.'}</div>}
        {filtered.map(r=>{
          const title=r.content?.title||'Document du '+new Date(r.created_at).toLocaleDateString('fr-TN');
          const locked=r.state==='processing'&&Date.now()-Date.parse(r.created_at)<180000;
          return <article key={r.id} className="flex items-start gap-3 border-b py-5 text-sm">
            <input type="checkbox" className="mt-1 size-4 accent-indigo-600" checked={selected.includes(r.id)}
              disabled={r.state!=='ready'||(!selected.includes(r.id)&&selected.length>=3)}
              aria-label={'Choisir '+title} onChange={e=>{setMatches([]);select(e.target.checked?[...selected,r.id]:selected.filter(x=>x!==r.id));}}/>
            <div className="min-w-0 flex-1"><strong>{title}</strong>
              <p className="my-1 text-xs text-slate-600">{r.kind==='source'?'Import':'Création'} · {!locked&&r.state==='processing'?'Interrompu':states[r.state]} {r.content&&'· '+r.content.exercises.length+' ex. · T'+r.content.term}</p>
              <div className="flex flex-wrap gap-4 text-primary">
                {r.content&&<button className="py-2 font-semibold" onClick={()=>{edit({id:r.id,paper:r.content!});window.scrollTo(0,0);}}>{r.state==='review'?'Vérifier':'Modifier / Imprimer'}</button>}
                {r.kind==='source'&&<button className="py-2" onClick={()=>run({action:'open',id:r.id},'Ouverture…')}>PDF original</button>}
                {!locked&&!r.content&&r.kind==='source'&&<button onClick={()=>run({action:'retry',id:r.id},'Analyse…')}>Réessayer</button>}
              </div>
            </div>
            <Button variant="ghost" size="icon" aria-label={'Supprimer '+title} disabled={locked}
              onClick={()=>{if(confirm('Supprimer définitivement « '+title+' » ?')) void run({action:'delete',id:r.id},'Suppression…');}}><Trash2/></Button>
          </article>;
        })}
      </section>
      <form className="self-start rounded-2xl border bg-white p-6 shadow-soft" onSubmit={e=>{e.preventDefault();void run({action:'generate',ids:selected,plan},'Création du sujet et du corrigé…');}}>
        <h2 className="flex items-center gap-2 text-lg font-bold"><FileText size={19}/>Créer une variante</h2>
        <p className="my-3 text-sm text-slate-600">Cochez 1 à 3 documents vérifiés pour inspirer le nouveau sujet.</p>
        <Settings value={plan} update={v=>configure({...plan,...v})} generating/>
        <label>Niveau<select value={plan.level} onChange={e=>configure({...plan,level:e.target.value})}>{levels.map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Exercices<input type="number" min={1} max={8} value={plan.count||''} required onChange={e=>configure({...plan,count:+e.target.value})}/></label>
        <label>Consignes<textarea rows={3} maxLength={600} placeholder="Groupe B, même difficulté, nouvelles données…" value={plan.instructions} onChange={e=>{setMatches([]);configure({...plan,instructions:e.target.value});}}/></label>
        <Button type="button" className="mt-3 w-full" variant="outline"
          disabled={!plan.instructions.trim()||!rows.some(r=>r.kind==='source'&&r.state==='ready')}
          onClick={()=>run({action:'suggest',query:plan.instructions},'Recherche dans vos exercices…')}>Trouver des sources similaires</Button>
        <p className="mt-2 text-xs text-slate-600">Les suggestions remplacent la sélection à partir de vos consignes. Vérifiez les sources avant de générer.</p>
        {matches.map(m=><p key={m.document_id} className="mt-2 text-xs font-semibold">{rows.find(r=>r.id===m.document_id)?.content?.title} · Ex. {m.exercise_no}</p>)}
        <Button className="mt-5 w-full" disabled={!selected.length}>{selected.length ? 'Générer à partir de '+selected.length+(selected.length===1?' source':' sources') : 'Choisir une source'}</Button>
      </form>
    </fieldset>
  </main>;
}

type Meta=Pick<Paper,'term'|'format'|'minutes'>;
function Settings({value,update,generating=false}:{value:Meta;update:(v:Partial<Meta>)=>void;generating?:boolean}) {
  return <>
    <label>Document<select value={value.format} onChange={e=>update({format:e.target.value})}>
      {formats.filter(x=>!generating||x!=='Corrigé').map(x=><option key={x}>{x}</option>)}
    </select></label>
    <div className="grid grid-cols-2 gap-3">
      <label>Trimestre<select value={value.term} onChange={e=>update({term:+e.target.value})}>{[1,2,3].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Durée (min)<input type="number" min={0} max={300} value={value.minutes} onChange={e=>update({minutes:+e.target.value})}/></label>
    </div>
  </>;
}

function Editor({initial,busy,close,save}:{initial:Paper;busy:string;close:()=>void;save:(v:Paper)=>void}) {
  const [doc,set]=useState(initial);
  const [answers,show]=useState(false);
  const [heading,rename]=useState('');
  const total=doc.exercises.reduce((n,e)=>n+e.points,0);
  function print(correction:boolean) {
    show(correction);
    requestAnimationFrame(()=>requestAnimationFrame(()=>window.print()));
  }
  return <main className="teacher mx-auto max-w-3xl p-5">
    <form className="print:hidden" onSubmit={e=>{e.preventDefault();save(doc);}}>
      <fieldset disabled={!!busy}>
        <div className="flex items-center justify-between">
          <Button variant="ghost" type="button" onClick={()=>{if(doc===initial||confirm('Quitter sans enregistrer ?')) close();}}><ArrowLeft/>Bibliothèque</Button>
          <Button>{busy||'Valider et enregistrer'}</Button>
        </div>
        <h1 className="mb-2 mt-6 text-2xl font-bold">Vérifier le document</h1>
        <p className="text-sm text-slate-600">Relisez les formules, les données et le corrigé avant de distribuer ce document.</p>
        <label>Titre<input required maxLength={160} value={doc.title} onChange={e=>set({...doc,title:e.target.value})}/></label>
        <Settings value={doc} update={v=>set({...doc,...v})}/>
        <div className="mt-6 flex justify-between font-bold"><h2>Exercices</h2><span>Total · {total} pts</span></div>
        {doc.exercises.map((item,i)=>{
          function change(key:keyof typeof item,value:string|number) {
            set({...doc,exercises:doc.exercises.map((x,j)=>i===j?{...x,[key]:value}:x)});
          }
          return <section key={i} className="my-4 rounded-xl border bg-card p-4">
            <div className="flex items-center justify-between"><strong>Exercice {i+1}</strong>
              <Button type="button" variant="ghost" size="icon" aria-label="Retirer cet exercice" disabled={doc.exercises.length===1}
                onClick={()=>set({...doc,exercises:doc.exercises.filter((_,j)=>i!==j)})}><Trash2/></Button></div>
            <div className="grid grid-cols-[1fr_90px] gap-4">
              <label>Chapitre<input required maxLength={120} value={item.chapter} onChange={e=>change('chapter',e.target.value)}/></label>
              <label>Points<input type="number" min={0} max={20} step={0.25} value={item.points} onChange={e=>change('points',+e.target.value)}/></label>
            </div>
            <label>Énoncé<textarea required rows={6} maxLength={6000} value={item.question} onChange={e=>change('question',e.target.value)}/></label>
            <label>Corrigé<textarea rows={5} maxLength={8000} value={item.answer} onChange={e=>change('answer',e.target.value)}/></label>
          </section>;
        })}
        <Button type="button" variant="outline" disabled={doc.exercises.length>=30}
          onClick={()=>set({...doc,exercises:[...doc.exercises,{chapter:'',points:0,question:'',answer:''}]})}><Plus/>Ajouter un exercice</Button>
        <label>En-tête pour l’impression<input placeholder="Lycée · Professeur · Classe" value={heading} onChange={e=>rename(e.target.value)}/></label>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={()=>print(false)}><Printer/>Sujet</Button>
          <Button type="button" variant="outline" disabled={doc.exercises.some(x=>!x.answer.trim())} onClick={()=>print(true)}><Printer/>Corrigé</Button>
          <Button className="ml-auto">{busy||'Enregistrer'}</Button>
        </div>
      </fieldset>
    </form>
    <article className="hidden font-serif text-black print:block">
      <header className="border-b border-black pb-3">{heading}
        <h1 className="text-center text-xl font-bold">{answers?'Corrigé — ':''}{doc.title}</h1>
        <p className="text-center">4ᵉ Sciences expérimentales · Trimestre {doc.term}{doc.minutes?' · '+doc.minutes+' min':''}</p>
      </header>
      {doc.exercises.map((e,i)=><section key={i} className="mt-6">
        <h2 className="mb-2 break-after-avoid font-bold">Exercice {i+1}{e.points?' ('+e.points+' pts)':''}</h2>
        <p className="whitespace-pre-wrap">{answers?e.answer:e.question}</p>
      </section>)}
    </article>
  </main>;
}
