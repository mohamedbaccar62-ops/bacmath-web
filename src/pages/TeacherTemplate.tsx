import { PaperMath } from './PaperMath';
import { useState } from 'react';
import { toast } from 'sonner';
import { Save, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { examHeader, printTemplate, type PrintTemplate } from '../../supabase/functions/_shared/print.ts';
import { classLabel, type Paper } from '../../supabase/functions/_shared/teacher.ts';

type Saved=PrintTemplate & {name:string};
const blank:Saved={...printTemplate({layout:'bac'}),name:''};
const key=(owner:string)=>'bacmath.prof.templates.v1.'+owner;

function read(owner:string):Saved[] {
  try {
    const data=JSON.parse(localStorage.getItem(key(owner))||'[]');
    if(Array.isArray(data)) return data.map(item=>({...printTemplate(item),name:String(item.name)}));
  } catch { /* Templates are optional when storage is unavailable. */ }
  return [];
}

export function useTemplates(owner:string) {
  const [loading,setLoading]=useState(false);
  const [saved,store]=useState(()=>read(owner));
  const [current,edit]=useState(saved[0]??blank);
  function persist(next:Saved[],selection:Saved) {
    try {
      localStorage.setItem(key(owner),JSON.stringify(next));
      store(next);
      edit(selection);
      return true;
    } catch { toast.error('Stockage du navigateur indisponible ou plein.');return false; }
  }
  return {saved,current,edit,persist,loading,setLoading};
}

async function resizeLogo(file:File) {
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>3*1024*1024) throw Error();
  const bitmap=await createImageBitmap(file);
  try {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=192;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,192,192);
    const ratio=192/Math.max(bitmap.width,bitmap.height);
    const w=bitmap.width*ratio,h=bitmap.height*ratio;
    ctx.drawImage(bitmap,(192-w)/2,(192-h)/2,w,h);
    return canvas.toDataURL('image/jpeg',0.88);
  } finally { bitmap.close(); }
}

export function PaperHeader({doc,answers,t}:{doc:Paper;answers:boolean;t:PrintTemplate}) {
  if(t.layout==='bac') {
    const h=examHeader(doc,t,answers);
    return <header className="exam-banner">
      <div className="exam-institution">
        {t.logo&&<img src={t.logo} alt="Logo de l’établissement"/>}
        {h.institution.map((line,i)=><strong key={i}>{line.toUpperCase()}</strong>)}
      </div>
      <div className="exam-title"><strong>{h.title}</strong></div>
      <div className="exam-session"><strong>{h.session}</strong></div>
      {h.rows.flat().map(({label,value},i)=><div key={i}>
        <span>{label} :</span><strong>{value}</strong>
      </div>)}
    </header>;
  }
  const classic=t.layout==='classic';
  return <header className={'flex items-center gap-4 pb-3 '+(classic?'border-b border-black text-center font-serif text-black':'border-b-2 border-teal-700 font-sans text-slate-800')}>
    {t.logo&&<img className="size-14 shrink-0 object-contain" src={t.logo} alt="Logo de l’établissement"/>}
    <div className="min-w-0 flex-1 break-words">
      {[t.school,t.teacher,t.heading].map((line,i)=>line&&<p key={i} className="text-sm">{line}</p>)}
      <h2 className="my-1 text-lg font-bold sm:text-xl">{answers?'Corrigé — ':''}{doc.title||'Titre du document'}</h2>
      <p className="text-sm">{classLabel(doc.schoolClass)} · {doc.format} · Trimestre {doc.term}{doc.minutes?' · '+doc.minutes+' min':''}</p>
    </div>
  </header>;
}

export function TemplateEditor({templates,doc,answers}:{templates:ReturnType<typeof useTemplates>;doc:Paper;answers:boolean}) {
  const {saved,current:t,edit,persist,loading,setLoading}=templates;
  const name=t.name.trim();
  const existing=saved.find(item=>item.name===name);
  const dirty=JSON.stringify(t)!==JSON.stringify(existing??blank);
  function save() {
    const entry={...printTemplate(t),name};
    if(existing && dirty && !confirm('Remplacer le modèle « '+name+' » ?')) return;
    if(persist([entry,...saved.filter(item=>item!==existing)],entry)) toast.success('Modèle enregistré par défaut dans ce navigateur.');
  }
  async function upload(file:File) {
    setLoading(true);
    try {
      const logo=await resizeLogo(file);
      edit(prev=>({...prev,logo}));
    } catch { toast.error('Choisissez une image PNG ou JPEG valide de 3 Mo maximum.'); }
    finally { setLoading(false); }
  }
  return <fieldset disabled={loading} className="mt-8 border-t border-slate-200 pt-5">
    <legend className="pr-3 text-lg font-bold">Modèle d’impression</legend>
    <p className="text-sm text-slate-600">Le dernier modèle enregistré est réutilisé pour ce compte dans ce navigateur.</p>
    <div className="grid gap-x-4 sm:grid-cols-2">
      <label>Modèles enregistrés<select value={existing?.name??''} onChange={e=>{
        const next=saved.find(s=>s.name===e.target.value)??blank;
        if(!dirty||confirm('Abandonner les modifications du modèle ?')) edit(next);
      }}>
        <option value="">Nouveau modèle</option>
        {saved.map((s,i)=><option key={s.name} value={s.name}>{s.name}{i===0?' · Par défaut':''}</option>)}
      </select></label>
      <label>Nom du modèle<input maxLength={56} value={t.name} placeholder="Ex. Devoirs du lycée" onChange={e=>edit({...t,name:e.target.value})}/></label>
      <label>Établissement<input maxLength={100} placeholder="Nom du lycée" value={t.school} onChange={e=>edit({...t,school:e.target.value})}/></label>
      <label>Professeur<input maxLength={80} placeholder="Nom du professeur" value={t.teacher} onChange={e=>edit({...t,teacher:e.target.value})}/></label>
    </div>
    <div className={t.layout==='bac'?'grid gap-x-4 sm:grid-cols-[2fr_1fr]':''}>
    <label>{t.layout==='bac'?'Session ou année scolaire':'En-tête complémentaire'}<input maxLength={120} value={t.heading} placeholder={t.layout==='bac'?'Session principale 2026':'Année scolaire, groupe…'} onChange={e=>edit({...t,heading:e.target.value})}/></label>
    {t.layout==='bac'&&<label>Coefficient<input inputMode="decimal" maxLength={8} placeholder="Facultatif" value={t.coefficient}
      onChange={e=>edit({...t,coefficient:e.target.value})}/></label>}
    </div>
    <div className="my-4 flex flex-wrap items-center gap-2">
      <label className="upload inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold focus-within:ring-2">
        <Upload size={16}/>{loading?'Import…':t.logo?'Remplacer le logo':'Ajouter un logo'}
        <input type="file" className="sr-only" accept="image/png,image/jpeg" onChange={e=>{
          const file=e.target.files?.[0];e.target.value='';if(file) void upload(file);
        }}/>
      </label>
      {t.logo?<Button type="button" variant="ghost" onClick={()=>edit({...t,logo:''})}>Retirer le logo</Button>:<span className="text-xs text-slate-500">PNG ou JPEG · 3 Mo max.</span>}
    </div>
    <div className="rounded-xl bg-slate-100 p-3 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm">Aperçu de l’en-tête</strong>
        <div className="flex rounded-lg border bg-white p-1">
          {(['bac','modern','classic'] as const).map(layout=><button type="button" key={layout} aria-pressed={layout===t.layout}
            className={'rounded-md px-2 py-1 text-xs sm:px-3 sm:text-sm font-medium '+(layout===t.layout?'bg-slate-800 text-white':'text-slate-600')}
            onClick={()=>edit({...t,layout})}>{layout==='bac'?'Bac tunisien':layout==='modern'?'Moderne':'Classique'}</button>)}
        </div>
      </div>
      <div className="paper-sample bg-white p-2 shadow-sm sm:p-4">
        <PaperHeader doc={doc} answers={answers} t={t}/>
        <div className={'mt-4 flex justify-between font-bold '+(t.layout==='modern'?'text-teal-800':'font-serif text-black')}>
          <span>Exercice 1</span><span>{doc.exercises[0]?.points?doc.exercises[0].points+' pts':''}</span>
        </div>
      </div>
    </div>
    <div className="mt-3 flex flex-wrap gap-2">
      <Button type="button" variant="outline" disabled={!name} onClick={save}><Save/>{existing?'Mettre à jour et utiliser par défaut':'Enregistrer le modèle'}</Button>
      {existing&&<Button type="button" variant="ghost" onClick={()=>{
        if(confirm('Supprimer le modèle « '+name+' » ?')) {
          const next=saved.filter(s=>s!==existing);
          persist(next,next[0]??blank);
        }
      }}><Trash2/>Supprimer</Button>}
    </div>
  </fieldset>;
}

export function PrintablePaper({doc,answers,template}:{doc:Paper;answers:boolean;template:PrintTemplate}) {
  return (
    <article className="hidden font-serif text-black print:block">
      <PaperHeader doc={doc} answers={answers} t={template}/>
      {doc.exercises.map((e,i)=><section key={i} className="mt-7">
        <h2 className={'mb-2 break-after-avoid font-bold '+(template.layout==='modern'?'font-sans text-teal-800':'')}>Exercice {i+1}{e.points?' ('+e.points+' pts)':''}</h2>
        <p className="whitespace-pre-wrap break-words leading-relaxed"><PaperMath text={answers?e.answer:e.question}/></p>
      </section>)}
    </article>
  );
}
