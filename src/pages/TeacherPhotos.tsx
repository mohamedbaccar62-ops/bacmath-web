import { useEffect,useRef,useState } from 'react';
import { Camera, Images, RotateCw, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { detectCorners,fullPage,loadPhoto,preparePhoto,rotate } from '@/lib/scan';
import { maxBytes } from '../../supabase/functions/_shared/teacher.ts';
import { pageLimit,scanPdf,type PageKind,type ScanPage } from '../../supabase/functions/_shared/photoPages.ts';

export function BlobImage({blob,alt}:{blob:Blob;alt:string}) {
  const [src,set]=useState('');
  useEffect(()=>{const url=URL.createObjectURL(blob);set(url);return ()=>URL.revokeObjectURL(url)},[blob]);
  return src?<img src={src} alt={alt} className="h-auto w-full"/>:null;
}

type Entry={page:ScanPage;warning:string};
export function TeacherPhotos({submit,initial=[]}:{initial?:ScanPage[];submit:(file:File)=>void}) {
  const [entries,set]=useState<Entry[]>(()=>initial.map(page=>({page,warning:''})));
  const [source,display]=useState<HTMLCanvasElement>();
  const [corners,adjust]=useState(fullPage);
  const [kind,choose]=useState<PageKind>('Sujet');
  const [handwritten,setHandwritten]=useState(false);
  const [enhance,contrast]=useState(true);
  const [loading,wait]=useState(false);
  const [queue,enqueue]=useState<File[]>([]);
  const holder=useRef<HTMLDivElement>(null);
  const [index,select]=useState(-1);
  useEffect(()=>{if(source)holder.current?.replaceChildren(source)},[source]);
  async function next(files:File[]) {
    display(undefined);adjust(fullPage());select(-1);
    if(!files.length){enqueue([]);return;}
    wait(true);
    try {
      for(let i=0;i<files.length;i++){
        try {const canvas=await loadPhoto(files[i]);display(canvas);adjust(detectCorners(canvas));enqueue(files.slice(i+1));return;}
        catch {toast.error('Photo illisible. Utilisez une image JPEG ou PNG de moins de 24 Mo.');}
      }
      enqueue([]);
    } finally {wait(false);}
  }
  function add(files:File[]) {
    if(files.length+entries.length>pageLimit) return toast.error('Choisissez quatre photos au maximum.');
    setHandwritten(false);contrast(true);
    void next(files);
  }
  async function accept() {
    if(!source)return;
    wait(true);
    try {
      const item=await preparePhoto(source,corners,kind,enhance,handwritten);
      if(item.warning&&!confirm(item.warning+'. Garder cette photo quand même ?'))return;
      const result=[...entries];
      result[index<0?result.length:index]=item;
      if(scanPdf(result.map(x=>x.page)).size>maxBytes) return toast.error('Le document dépasse 5 Mo. Recadrez ou retirez une photo.');
      set(result);
      await next(queue);
    } catch { toast.error('Vérifiez les quatre coins et la taille du recadrage.'); }
    finally {wait(false);}
  }
  function move(i:number,j:number) {
    const items=[...entries];[items[i],items[j]]=[items[j],items[i]];set(items);
  }
  return <fieldset disabled={loading} className="mb-3 min-w-0">
    {!source&&<div className="grid grid-cols-2 gap-2">
      {[true,false].map(camera=><label key={String(camera)} className={'scan-action flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-4 text-center text-sm font-semibold focus-within:ring-2 '+(camera?'bg-primary text-white':'bg-white text-primary')}>
        {camera?<Camera/>:<Images/>}{camera?'Prendre une photo':'Galerie'}
        <input className="sr-only" type="file" disabled={entries.length>=pageLimit} multiple={!camera} accept="image/*" capture={camera?'environment':undefined}
          onChange={e=>{add(Array.from(e.target.files??[]));e.target.value='';}}/>
      </label>)}
    </div>}
    {loading&&<p role="status">Préparation de la photo…</p>}
    {source&&<div className="rounded-xl border bg-white p-4">
      <strong>Recadrer la page{queue.length>0?' · '+queue.length+' à suivre':''}</strong>
      <p className="mb-4 text-sm text-slate-600">Placez les quatre points sur les coins du papier pour redresser la page.</p>
      <div className="relative mx-auto my-5" style={{maxWidth:'min(100%, '+(52*source.width/source.height)+'vh)'}}>
        <div ref={holder} className="scan-canvas" style={{filter:enhance?'contrast(120%)':'none'}}/>
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polygon points={corners.map(c=>c.x*100+','+c.y*100).join(' ')} fill="none" stroke="#4f46e5" strokeWidth="0.7"/>
        </svg>
        {corners.map((point,i)=><button type="button" key={i} aria-label={'Coin '+(i+1)} className="absolute flex size-10 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
          style={{left:point.x*100+'%',top:point.y*100+'%'}}
          onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={e=>{
            if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
            const rect=holder.current!.getBoundingClientRect();
            const clamp=(n:number)=>Math.min(1,Math.max(0,n));
            adjust(corners.map((c,j)=>i===j?{x:clamp((e.clientX-rect.left)/rect.width),y:clamp((e.clientY-rect.top)/rect.height)}:c));
          }}><span className="size-5 rounded-full border-2 border-white bg-indigo-600 shadow"/></button>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={()=>{display(rotate(source));adjust(fullPage());}}><RotateCw/>Pivoter</Button>
        <Button type="button" variant="ghost" onClick={()=>adjust(fullPage())}>Réinitialiser</Button>
      </div>
      <label><input type="checkbox" checked={handwritten} onChange={e=>{
        setHandwritten(e.target.checked);
        contrast(true);
      }}/> Écriture manuscrite</label>
      {handwritten&&<p className="mt-1 text-sm text-slate-600">Gardez les traits fins visibles. Les ratures et symboles ambigus seront à vérifier.</p>}
      <label><input type="checkbox" checked={enhance} onChange={e=>contrast(e.target.checked)}/> {handwritten?'Faire ressortir l’encre pâle':'Renforcer le contraste'}</label>
      <label>Contenu de la page<select value={kind} onChange={e=>choose(e.target.value as PageKind)}>
        <option>Sujet</option><option>Corrigé</option><option>Mixte</option>
      </select></label>
      <div className="mt-4 flex flex-wrap gap-2"><Button type="button" onClick={accept}>Garder la page</Button>
        <Button type="button" variant="outline" onClick={()=>next(queue)}>Annuler</Button></div>
    </div>}
    {!source&&entries.map(({page,warning},i)=><div key={i} className="mt-3 flex flex-wrap items-center gap-2 border-b pb-2">
      <button type="button" className="w-12" aria-label={'Recadrer la page '+(i+1)} onClick={async()=>{
        wait(true);
        try {display(await loadPhoto(new File([page.image],'page.jpg',{type:'image/jpeg'})));select(i);choose(page.kind);setHandwritten(!!page.handwritten);contrast(false);}
        finally {wait(false);}
      }}><BlobImage blob={page.image} alt={'Page '+(i+1)}/></button>
      <span className="flex-1 text-sm">{i+1} · {page.kind}{page.handwritten&&' · Manuscrit'}{warning&&<small className="block text-amber-800">{warning}</small>}</span>
      <Button type="button" variant="ghost" size="icon" aria-label="Monter" disabled={!i} onClick={()=>move(i,i-1)}><ArrowUp/></Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Descendre" disabled={i===entries.length-1} onClick={()=>move(i,i+1)}><ArrowDown/></Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Retirer la page" onClick={()=>set(entries.filter((_,j)=>i!==j))}><Trash2/></Button>
    </div>)}
    {!source&&entries.length>0&&<Button type="button" disabled={loading} className="mt-4 w-full" onClick={()=>{
      submit(new File([scanPdf(entries.map(e=>e.page))],'photos.pdf',{type:'application/pdf'}));
    }}>Lire les photos · {entries.length}/{pageLimit}</Button>}
  </fieldset>;
}
