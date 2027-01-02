import { useState, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { scanPages, pageLimit, partialScan, uncertain, type ScanInfo } from '../../supabase/functions/_shared/photoPages.ts';
import type { Exercise } from '../../supabase/functions/_shared/teacher.ts';
import { PaperMath } from './PaperMath';
import { BlobImage, TeacherPhotos } from './TeacherPhotos';

export function PhotoReview({id,scan,exercises,change,append}:{append:(file:File)=>void;id:string;scan:ScanInfo;exercises:Exercise[];
  change?:(index:number,key:'question'|'answer',value:string)=>void}) {
  const [adding,add]=useState(false);
  const p=scan.printed;
  const partial=partialScan(scan);
  const details=[p?.minutes&&p.minutes+' min',p?.coefficient&&'Coefficient '+p.coefficient,p?.session,p?.year].filter(Boolean);
  const [editing,edit]=useState<'question'|'answer'>();
  const input=useRef<HTMLTextAreaElement>(null);
  function correct(key:'question'|'answer',start:number,length:number) {
    edit(key);
    requestAnimationFrame(()=>{
      input.current?.focus();
      input.current?.setSelectionRange(start,start+length);
    });
  }
  const [page,setPage]=useState(scan.locations[0]?.page??1);
  const [focus,select]=useState<number|undefined>(0);
  const [zoom,setZoom]=useState(1);
  const [figure,setFigure]=useState<number>();
  const result=useQuery({
    queryKey:['photo-source',id],gcTime:0,staleTime:Infinity,retry:false,
    queryFn:async({signal})=>{
      const {data,error}=await supabase.functions.invoke('teacher',{body:{action:'open',id}});
      if(error||!data?.url) throw Error();
      const res=await fetch(data.url,{signal,cache:'no-store'});
      if(!res.ok) throw Error();
      const pages=await scanPages(await res.blob());
      if(!pages.length)throw Error();
      return pages;
    }
  });
  const location=focus===undefined?null:scan.locations[focus];
  const zone=figure===undefined?location?.zone:location?.figures?.[figure];
  const current=result.data?.[page-1];
  return <section id="photos" className="my-5 rounded-xl border bg-slate-50 p-3">
    {details.length>0&&<p className="mb-3 text-sm font-semibold text-indigo-900">Sur le sujet · {details.join(' · ')}</p>}
    {partial&&<div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <strong>Document incomplet{p?.total?' · '+(p.pages.length||scan.count)+' / '+p.total+' pages':''}</strong>
      {p?.total&&p.pages.length>0&&p.pages.length<p.total?<p>Pages manquantes · {Array.from({length:p.total},(_,i)=>i+1).filter(n=>!p.pages.includes(n)).join(', ')}</p>:null}
      {scan.locations.map((l,i)=>l.continues&&<p key={i}>Exercice {i+1} · suite possible</p>)}
      {scan.count<pageLimit&&<button type="button" disabled={!result.data} onClick={()=>add(!adding)} className="my-2 rounded-md bg-indigo-700 px-3 py-2 font-semibold text-white disabled:opacity-60">{adding?'Annuler':'Ajouter des pages'}</button>}
      {adding&&result.data?<><p className="mb-3">Une nouvelle lecture sera créée à partir des photos. Les modifications non enregistrées seront perdues.</p>
        <TeacherPhotos initial={result.data} submit={append}/></>:<a href="#validation-photo" className="block py-1 underline">Continuer avec cet extrait</a>}
    </div>}
    <h2 className="font-bold">Comparer avec les photos</h2>
    <p className="mt-1 text-sm text-slate-600">{scan.verified?'Deux lectures effectuées.':'Seconde lecture indisponible. Vérifiez toute la transcription.'} Contrôlez les signes, indices, figures et barèmes.</p>
    <div className="my-3 flex flex-wrap items-center gap-2">
      {scan.locations.map((loc,i)=>exercises[i]&&<button type="button" key={i} id={'scan-tab-'+i} className="rounded-lg border bg-white px-3 py-2 text-sm aria-pressed:bg-indigo-100"
        aria-pressed={focus===i&&figure===undefined} onClick={()=>{edit(undefined);setFigure(undefined);setPage(loc.page);select(i);setZoom(1);}}>Ex. {i+1}{(uncertain.test(exercises[i].question)||uncertain.test(exercises[i].answer))&&<span className="font-semibold text-amber-800"> · À vérifier</span>}</button>)}
    </div>
    {location?.figures?.map((_,i)=><button type="button" key={i} aria-pressed={figure===i}
      className="mb-2 mr-2 rounded border bg-white px-3 py-2 text-sm aria-pressed:bg-indigo-100"
      onClick={()=>{setFigure(i);setZoom(1);}}>Figure ou tableau {i+1}</button>)}
    {current&&<div className="max-h-[44vh] overflow-auto rounded-lg border bg-white" key={page+'-'+focus+'-'+figure}>
      <div style={{width:zoom*100+'%'}}>
        <div className="overflow-hidden" style={zone?{aspectRatio:String(current.width*(zone[2]-zone[0])/(current.height*(zone[3]-zone[1])))}:{}}>
          <div style={zone?{width:10000/(zone[2]-zone[0])+'%',transform:'translate(-'+zone[0]+'%, -'+zone[1]+'%)'}:{}}>
            <BlobImage blob={current.image} alt={'Photo '+page}/>
          </div>
        </div>
      </div>
    </div>}
    {current?.handwritten&&<p className="mt-2 text-sm text-indigo-900">Manuscrit · Vérifiez les exposants, les signes et les corrections dans la marge.</p>}
    {result.isLoading&&<p>Chargement des photos…</p>}
    {result.isError&&<button type="button" onClick={()=>result.refetch()} className="text-primary underline">Recharger les photos</button>}
    <div className="mt-3 flex flex-wrap gap-2">
      {result.data?.map((p,i)=><button key={i} type="button" aria-pressed={page===i+1&&focus===undefined} className="rounded-md border bg-white p-2 text-xs aria-pressed:bg-indigo-100"
        onClick={()=>{edit(undefined);setFigure(undefined);setPage(i+1);select(undefined);setZoom(1);}}>{i+1} · {p.kind}{p.handwritten&&' · Manuscrit'}</button>)}
      <button type="button" className="ml-auto rounded-md border bg-white px-3 text-sm" onClick={()=>setZoom(zoom===3?1:zoom+1)}>Zoom ×{zoom}</button>
    </div>
    {focus!==undefined&&exercises[focus]&&<div className="mt-3 break-words rounded-lg bg-white p-3 text-sm">
      <strong>Exercice {focus+1} · {exercises[focus].points} pts</strong>
      {(['question','answer'] as const).map(key=>
        <div key={key}>
          <button type="button" className="my-2 block py-1 font-semibold text-primary underline" onClick={()=>correct(key,0,0)}>
            {key==='question'?'Modifier l’énoncé':exercises[focus].answer?'Modifier le corrigé':'Ajouter un corrigé'}
          </button>
          {editing===key&&change?<><textarea className="!text-base" aria-label="Modifier la lecture" ref={input} rows={8}
            maxLength={key==='question'?6000:8000} value={exercises[focus][key]} onChange={e=>change(focus,key,e.target.value)}/>
            <button className="my-2 font-semibold text-primary" type="button" onClick={()=>edit(undefined)}>Terminé</button></>:
            <Reading text={exercises[focus][key]} correct={(a,b)=>correct(key,a,b)}/>}
        </div>)}
      {(uncertain.test(exercises[focus].question)||uncertain.test(exercises[focus].answer))&&<p className="mb-2 text-xs text-amber-800">Touchez le passage surligné pour le corriger.</p>}

    </div>}
  </section>;
}

// Match offsets refer to the editable Unicode string, including the delimiters.
export function Reading({text,correct}:{text:string;correct?:(start:number,length:number)=>void}) {
  function highlight(value:string,offset:number) {
    return value.split(/(⟦[^⟧]*⟧|\[(?:illisible|incertain|à vérifier)[^\]]*\])/giu).map((part,i)=>{
      const start=offset;
      offset+=part.length;
      if(!(i%2))return <PaperMath text={part} key={i}/>;
      return correct?<button type="button" className="rounded bg-amber-200 px-1 font-semibold underline" key={i}
        onClick={()=>correct(start,part.length)}>{part}</button>:<mark key={i} className="bg-amber-200">{part}</mark>;
    });
  }
  return <p className="my-2 whitespace-pre-wrap font-serif text-lg leading-relaxed">{highlight(text,0)}</p>;
}
