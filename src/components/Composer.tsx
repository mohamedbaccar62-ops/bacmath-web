import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  CHAPTERS,
  COUNTER_FROM,
  DIFFICULTIES,
  DOCUMENT_TYPES,
  MAX_PROMPT_LENGTH,
  POINTS_OPTIONS,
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
/* Variante mobile : pastilles plus grandes (44 px de zone tactile). */
const sheetChipBase =
  'inline-flex shrink-0 items-center gap-1 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors';
const sheetSelectClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

/** Hauteur maximale de la zone de saisie mobile : 4 lignes, puis défilement. */
const MAX_TEXTAREA_LINES = 4;
const TEXTAREA_LINE_HEIGHT = 24;
const TEXTAREA_PADDING_Y = 20;

/** `true` sur desktop (>= 1024 px) : Entrée envoie, sinon Entrée = retour à la ligne. */
function isDesktopViewport(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;
}

export default function Composer({ role, prefill, busy, sending, onSend }: ComposerProps) {
  const isProf = role === 'prof';

  const [type, setType] = useState<DocumentType>('Exercice');
  // Vide = « Auto » : c'est l'agent qui choisit le(s) chapitre(s).
  const [chapters, setChapters] = useState<Chapter[]>([]);
  // `null` = « Auto » : c'est l'agent qui choisit le niveau.
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [withSolution, setWithSolution] = useState(true);
  // `null` = « Auto » : aucun barème imposé.
  const [points, setPoints] = useState<number | null>(null);
  const [freeText, setFreeText] = useState('');
  const [pending, setPending] = useState(false);
  // Feuille d'options du Composer mobile.
  const [sheetOpen, setSheetOpen] = useState(false);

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

  // Une valeur pré-remplie hors liste (exemple) doit rester affichable.
  const pointsChoices = useMemo(() => {
    const list: number[] = [...POINTS_OPTIONS];
    if (points !== null && !list.includes(points)) list.push(points);
    return list.sort((a, b) => a - b);
  }, [points]);

  /* --- Zone de saisie mobile : 1 à 4 lignes, puis défilement. --- */
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const max = TEXTAREA_LINE_HEIGHT * MAX_TEXTAREA_LINES + TEXTAREA_PADDING_Y;
    // Le placeholder gonfle `scrollHeight` dans Chromium : on le retire le temps
    // d'une mesure, sinon la zone s'ouvre sur 4 lignes dès l'arrivée.
    const savedPlaceholder = el.placeholder;
    el.placeholder = '';
    el.style.height = 'auto';
    const needed = el.scrollHeight + 2;
    el.placeholder = savedPlaceholder;
    el.style.height = `${Math.min(needed, max)}px`;
    el.style.overflowY = needed > max ? 'auto' : 'hidden';
  }, [freeText]);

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
      if (ok) {
        setFreeText('');
        setSheetOpen(false);
      }
    } finally {
      setPending(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    // Sur mobile, Entrée ajoute une ligne : c'est le bouton qui envoie.
    if (!isDesktopViewport()) return;
    event.preventDefault();
    void submit();
  };

  /** Un réglage autre que « Auto » / par défaut est-il choisi ? (pastille du bouton Options) */
  const hasCustomOptions =
    type !== 'Exercice' || chapters.length > 0 || difficulty !== null || points !== null;

  const sendButton = hasActiveJob ? (
    <button
      type="button"
      onClick={() => void cancel()}
      disabled={cancelling}
      title={fr.composer.stopHint}
      aria-label={fr.composer.stop}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-600 text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300"
    >
      <span aria-hidden="true" className="block h-3.5 w-3.5 rounded-[3px] bg-current" />
    </button>
  ) : (
    <button
      type="submit"
      disabled={disabled}
      aria-label={fr.composer.send}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-indigo-300"
    >
      {sending || pending ? (
        <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      ) : (
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
          className="h-5 w-5"
        >
          <path d="M10 16.5V4M5 8.5 10 3.5l5 5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );

  return (
    <>
      {/* ---------- Desktop : Composer actuel, inchangé ---------- */}
      <form
        onSubmit={submit}
        className="hidden rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:block"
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
              value={points === null ? '' : String(points)}
              onChange={(event) =>
                setPoints(event.target.value === '' ? null : Number(event.target.value))
              }
              className={selectClass}
            >
              <option value="">{fr.composer.auto}</option>
              {pointsChoices.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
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

      {/* ---------- Mobile : une ligne repliée + feuille d'options ---------- */}
      <form
        onSubmit={submit}
        className="px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 lg:hidden"
      >
        {hasActiveJob && !tooLong && (
          <p className="mb-1.5 text-xs text-amber-600">{fr.composer.activeJob}</p>
        )}

        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            className="relative flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 active:bg-slate-50"
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              aria-hidden="true"
              className="h-4 w-4"
            >
              <path d="M3 6h9M15 6h2M3 14h3M9 14h8" strokeLinecap="round" />
              <circle cx="13.5" cy="6" r="1.75" />
              <circle cx="7.5" cy="14" r="1.75" />
            </svg>
            {fr.composer.options}
            {hasCustomOptions && (
              <span
                aria-hidden="true"
                className="absolute right-1 top-1 h-2 w-2 rounded-full bg-indigo-600 ring-2 ring-white"
              />
            )}
          </button>

          <textarea
            ref={textareaRef}
            value={freeText}
            onChange={(event) => setFreeText(event.target.value)}
            onKeyDown={onKeyDown}
            maxLength={MAX_PROMPT_LENGTH}
            rows={1}
            placeholder={fr.composer.placeholderMobile}
            className="block min-h-[44px] w-full min-w-0 flex-1 resize-none rounded-2xl border border-slate-300 px-3 py-2.5 text-base leading-6 text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />

          {sendButton}
        </div>

        {tooLong && <p className="mt-1 text-xs text-red-600">{fr.composer.tooLong}</p>}
        {freeText.length > COUNTER_FROM && (
          <p className="mt-1 text-right text-[11px] text-slate-400" aria-live="polite">
            {fr.composer.counter(prompt.length, MAX_PROMPT_LENGTH)}
          </p>
        )}
      </form>

      {/* ---------- Feuille d'options (mobile) ---------- */}
      {sheetOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            onClick={() => setSheetOpen(false)}
            aria-hidden="true"
            className="absolute inset-0 bg-slate-900/50"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={fr.composer.options}
            className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-white pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-2xl"
          >
            <div className="sticky top-0 z-10 bg-white px-4 pb-2 pt-3">
              <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-slate-300" />
              <div className="mt-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">{fr.composer.options}</h2>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label={fr.common.close}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 active:bg-slate-100"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="space-y-4 px-4 pb-1">
              <div
                className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
                role="group"
                aria-label={fr.composer.type}
              >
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
                      className={`tap ${sheetChipBase} ${
                        locked ? chipLocked : selected ? chipOn : chipOff
                      }`}
                    >
                      {locked && <span aria-hidden="true">🔒</span>}
                      {option}
                    </button>
                  );
                })}
              </div>

              {isExam ? (
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-slate-500">
                    {fr.composer.chapters}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={chapters.length === 0}
                      onClick={() => setChapters([])}
                      className={`tap ${sheetChipBase} ${chapters.length === 0 ? chipOn : chipOff}`}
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
                          className={`tap ${sheetChipBase} ${selected ? chipOn : chipOff}`}
                        >
                          {chapter}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-500">
                    {fr.composer.chapter}
                  </span>
                  <select
                    value={chapters[0] ?? ''}
                    onChange={(event) =>
                      setChapters(event.target.value ? [event.target.value as Chapter] : [])
                    }
                    className={`tap ${sheetSelectClass}`}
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

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-500">
                  {fr.composer.difficulty}
                </span>
                <select
                  value={difficulty ?? ''}
                  onChange={(event) =>
                    setDifficulty((event.target.value || null) as Difficulty | null)
                  }
                  className={`tap ${sheetSelectClass}`}
                >
                  <option value="">{fr.composer.auto}</option>
                  {DIFFICULTIES.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-500">
                  {fr.composer.points}
                </span>
                <select
                  value={points === null ? '' : String(points)}
                  onChange={(event) =>
                    setPoints(event.target.value === '' ? null : Number(event.target.value))
                  }
                  className={`tap ${sheetSelectClass}`}
                >
                  <option value="">{fr.composer.auto}</option>
                  {pointsChoices.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                role="switch"
                aria-checked={withSolution}
                onClick={() => setWithSolution((prev) => !prev)}
                className="tap flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-left"
              >
                <span className="text-sm font-medium text-slate-700">
                  {fr.composer.withSolution}
                </span>
                <span
                  aria-hidden="true"
                  className={`relative block h-6 w-11 shrink-0 rounded-full transition-colors ${
                    withSolution ? 'bg-indigo-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      withSolution ? 'translate-x-[22px]' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="tap w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors active:bg-indigo-700"
              >
                {fr.composer.apply}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
