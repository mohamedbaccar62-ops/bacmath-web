import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  CHAPTERS,
  DEFAULT_POINTS,
  DIFFICULTIES,
  DOCUMENT_TYPES,
  MAX_PROMPT_LENGTH,
  type Chapter,
  type ComposerPrefill,
  type Difficulty,
  type DocumentType,
} from '../lib/constants';
import { fr } from '../lib/fr';
import { buildPrompt } from '../lib/promptBuilder';
import type { Role } from '../lib/types';
import { useActiveJobCancel } from '../hooks/useJob';

interface ComposerProps {
  role: Role;
  /** Contenu imposé par une carte d'exemple de l'écran d'accueil. */
  prefill: ComposerPrefill | null;
  /** Une génération est déjà en cours pour cet utilisateur. */
  busy: boolean;
  /** Envoi en cours (réseau). */
  sending: boolean;
  /** Renvoie `true` si le job a bien été créé (le Composer se vide alors). */
  onSend: (prompt: string) => Promise<boolean>;
}

const chipBase =
  'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors';
const chipOn = 'border-indigo-600 bg-indigo-600 text-white';
const chipOff = 'border-slate-300 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700';
const chipLocked = 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400';
const selectClass =
  'rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

export default function Composer({ role, prefill, busy, sending, onSend }: ComposerProps) {
  const isProf = role === 'prof';

  const [type, setType] = useState<DocumentType>('Exercice');
  // Vide = « Auto » : c'est l'agent qui choisit le(s) chapitre(s).
  const [chapters, setChapters] = useState<Chapter[]>([]);
  // `null` = « Auto » : c'est l'agent qui choisit le niveau.
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [withSolution, setWithSolution] = useState(true);
  // `null` = « Standard » : aucun barème imposé.
  const [points, setPoints] = useState<number | null>(null);
  const [freeText, setFreeText] = useState('');
  const [pending, setPending] = useState(false);

  // Application d'un exemple cliqué sur l'écran d'accueil.
  useEffect(() => {
    if (!prefill) return;
    setType(prefill.type);
    setChapters([...prefill.chapters]);
    setDifficulty(prefill.difficulty);
    setWithSolution(prefill.withSolution);
    setPoints(prefill.points);
    setFreeText(prefill.freeText);
  }, [prefill]);

  // Bouton « Arrêter » : annule le job actif de la conversation affichée.
  const { jobId: activeJobId, cancelling, cancel } = useActiveJobCancel();
  const hasActiveJob = busy || Boolean(activeJobId);

  const isExam = type === 'Examen complet';
  const selectedChapters = isExam ? chapters : chapters.slice(0, 1);

  const prompt = useMemo(
    () =>
      buildPrompt({
        type,
        chapters: selectedChapters,
        difficulty,
        withSolution,
        points,
        freeText,
      }),
    [type, selectedChapters, difficulty, withSolution, points, freeText],
  );

  const tooLong = prompt.length > MAX_PROMPT_LENGTH;
  const disabled = busy || sending || pending || tooLong;

  const selectType = (next: DocumentType) => {
    setType(next);
  };

  const toggleChapter = (chapter: Chapter) => {
    setChapters((prev) =>
      prev.includes(chapter) ? prev.filter((item) => item !== chapter) : [...prev, chapter],
    );
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (disabled) return;
    setPending(true);
    try {
      const ok = await onSend(prompt);
      if (ok) setFreeText('');
    } finally {
      setPending(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <form
      onSubmit={submit}
      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={fr.composer.type}>
        {DOCUMENT_TYPES.map((option) => {
          const locked = !isProf && option !== 'Exercice';
          const selected = type === option;
          return (
            <button
              key={option}
              type="button"
              disabled={locked}
              aria-pressed={selected}
              title={locked ? fr.composer.lockTooltip : undefined}
              onClick={() => selectType(option)}
              className={`${chipBase} ${
                locked ? chipLocked : selected ? chipOn : chipOff
              }`}
            >
              {locked && <span aria-hidden="true">🔒</span>}
              {option}
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {isExam ? (
          <div className="flex w-full flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500">{fr.composer.chapters}</span>
            <button
              type="button"
              aria-pressed={chapters.length === 0}
              onClick={() => setChapters([])}
              className={`${chipBase} ${chapters.length === 0 ? chipOn : chipOff}`}
            >
              {fr.composer.auto}
            </button>
            {CHAPTERS.map((chapter) => {
              const selected = chapters.includes(chapter);
              return (
                <button
                  key={chapter}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleChapter(chapter)}
                  className={`${chipBase} ${selected ? chipOn : chipOff}`}
                >
                  {chapter}
                </button>
              );
            })}
          </div>
        ) : (
          <label className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500">{fr.composer.chapter}</span>
            <select
              value={chapters[0] ?? ''}
              onChange={(event) =>
                setChapters(event.target.value ? [event.target.value as Chapter] : [])
              }
              className={selectClass}
            >
              <option value="">{fr.composer.auto}</option>
              {CHAPTERS.map((chapter) => (
                <option key={chapter} value={chapter}>
                  {chapter}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-slate-500">{fr.composer.difficulty}</span>
          <select
            value={difficulty ?? ''}
            onChange={(event) =>
              setDifficulty((event.target.value || null) as Difficulty | null)
            }
            className={selectClass}
          >
            <option value="">{fr.composer.auto}</option>
            {DIFFICULTIES.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-slate-500">{fr.composer.points}</span>
          <select
            value={points === null ? '' : 'custom'}
            onChange={(event) =>
              setPoints(event.target.value === 'custom' ? DEFAULT_POINTS[type] : null)
            }
            className={selectClass}
          >
            <option value="">{fr.composer.standard}</option>
            <option value="custom">{fr.composer.customPoints}</option>
          </select>
          {points !== null && (
            <input
              type="number"
              min={1}
              max={20}
              step={1}
              value={points}
              aria-label={fr.composer.customPoints}
              onChange={(event) => {
                const next = Number(event.target.value);
                setPoints(Number.isFinite(next) ? Math.min(20, Math.max(1, next)) : 1);
              }}
              className={`${selectClass} w-16`}
            />
          )}
        </label>

        <label className="flex items-center gap-1.5 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={withSolution}
            onChange={(event) => setWithSolution(event.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-200"
          />
          {fr.composer.withSolution}
        </label>
      </div>

      <textarea
        value={freeText}
        onChange={(event) => setFreeText(event.target.value)}
        onKeyDown={onKeyDown}
        maxLength={MAX_PROMPT_LENGTH}
        rows={3}
        placeholder={fr.composer.placeholder}
        className="mt-2.5 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
      />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span
            className={`text-xs ${tooLong ? 'font-medium text-red-600' : 'text-slate-400'}`}
            aria-live="polite"
          >
            {fr.composer.counter(prompt.length, MAX_PROMPT_LENGTH)}
          </span>
          {tooLong && <p className="text-xs text-red-600">{fr.composer.tooLong}</p>}
          {hasActiveJob && !tooLong && (
            <p className="text-xs text-amber-600">{fr.composer.activeJob}</p>
          )}
        </div>

        {hasActiveJob ? (
          <button
            type="button"
            onClick={() => void cancel()}
            disabled={cancelling}
            title={fr.composer.stopHint}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300"
          >
            <span aria-hidden="true" className="block h-3 w-3 rounded-[2px] bg-current" />
            {cancelling ? fr.composer.stopping : fr.composer.stop}
          </button>
        ) : (
          <button
            type="submit"
            disabled={disabled}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-indigo-300"
          >
            {sending || pending ? fr.common.loading : fr.composer.send}
          </button>
        )}
      </div>

      <p className="mt-1.5 text-[11px] text-slate-400">{fr.composer.sendHint}</p>
    </form>
  );
}
