import { Clock3 } from 'lucide-react';
import type { estimatePaper } from '@/lib/teacherEstimate';

type Estimate=ReturnType<typeof estimatePaper>;

export function EstimatePanel({estimate,minutes,apply,partial}:{partial?:boolean;estimate:Estimate;minutes:number;apply:()=>void}) {
  const {items,work,review,low,high,level,suggested,complete}=estimate;
  if(!complete) return <p className="mt-4 text-sm text-slate-600">Complétez les énoncés pour estimer la durée et la difficulté.</p>;
  return <section aria-label="Estimation du sujet" className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><Clock3 size={16}/>{partial?'Temps estimé pour cet extrait':'Temps estimé'}</h2>
      <span className="text-sm">Difficulté estimée · <strong>{level}</strong></span>
    </div>
    <div className="mt-1 text-xl font-bold tabular-nums">{low} à {high} min</div>
    <div className="my-3 flex h-2 overflow-hidden rounded-full bg-slate-300" aria-hidden="true">
      {items.map((e,i)=><span key={i} className={i%2?'bg-indigo-400':'bg-indigo-700'} style={{width:100*e!.minutes/(work+review)+'%'}}/>)}
    </div>
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
      {items.map((e,i)=><li key={i}>Ex. {i+1} · {e!.minutes} min</li>)}
      <li>Relecture · {review} min</li>
    </ul>
    {partial?<p className="mt-3 text-sm">La durée du sujet complet reste inchangée.</p>:<div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
      <p className={minutes>0&&minutes<low?'font-semibold text-amber-800':'text-slate-700'}>
        {!minutes?'Durée non renseignée':minutes<low?'Prévoyez au moins '+(low-minutes)+' min de plus.':
          minutes>high?'Marge de '+(minutes-high)+' min au-delà de l’estimation.':'Durée prévue dans la fourchette.'}
      </p>
      {suggested<=300&&suggested!==minutes&&<button className="font-semibold text-primary underline underline-offset-4" type="button" onClick={apply}>Utiliser {suggested} min</button>}
    </div>}
    <details className="mt-2 text-xs leading-5 text-slate-600">
      <summary className="cursor-pointer">Comment estimer le temps nécessaire ?</summary>
      <p>Repère indicatif pour les énoncés en français. Le calcul tient compte de la longueur, des consignes et des raisonnements demandés. Il ajoute 10 % pour la relecture et une marge de ±20 %. Adaptez la durée au rythme de votre classe.</p>
    </details>
  </section>;
}
