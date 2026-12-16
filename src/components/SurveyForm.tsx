import { useRef, useState, type FormEvent } from 'react';
import { fr } from '../lib/fr';
import { supabase } from '../lib/supabase';

const MIN_IMPROVE = 20;
const MAX_IMPROVE = 1000;

type SurveyLevel = 'too_easy' | 'right' | 'too_hard';
type CorrectionDetail = 'very_detailed' | 'balanced' | 'concise';
type WouldUse = 'yes' | 'maybe' | 'no';
type DeclaredRole = 'student' | 'teacher';
type WantKey = keyof typeof fr.survey.wants;

export const LEVELS: readonly SurveyLevel[] = ['too_easy', 'right', 'too_hard'];
export const DETAILS: readonly CorrectionDetail[] = ['very_detailed', 'balanced', 'concise'];
export const WANTS: readonly WantKey[] = [
  'course_recall',
  'per_question_points',
  'common_mistakes',
  'alt_method',
  'bac_writing_tips',
  'result_check',
];
export const WOULD_USE: readonly WouldUse[] = ['yes', 'maybe', 'no'];
export const ROLES: readonly DeclaredRole[] = ['student', 'teacher'];

const FINAL_RESULTS = ['ok', 'pending', 'already_done'] as const;
type FinalResult = (typeof FINAL_RESULTS)[number];

const SOFT_ERRORS = ['not_eligible', 'too_short', 'low_quality', 'invalid'] as const;
type SoftError = (typeof SOFT_ERRORS)[number];

const chip = 'tap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors';
const chipOff = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
const chipOn = 'border-indigo-500 bg-indigo-50 text-indigo-700';

function Stars({
  value,
  onChange,
  label,
}: {
  value: number | null;
  onChange: (next: number) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-2 flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => {
        const active = value !== null && n <= value;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={fr.survey.starLabel(n)}
            onClick={() => onChange(n)}
            className={`flex h-11 w-11 items-center justify-center rounded-lg border text-2xl leading-none transition-colors ${
              active
                ? 'border-amber-300 bg-amber-50 text-amber-500'
                : 'border-slate-300 bg-white text-slate-300 hover:bg-slate-50'
            }`}
          >
            {active ? '★' : '☆'}
          </button>
        );
      })}
    </div>
  );
}

interface SurveyFormProps {
  /** Appelé quand la réponse est enregistrée (crédits à rafraîchir, carte à cacher). */
  onRecorded: () => void;
  onClose: () => void;
}

/**
 * Formulaire d'enquête (feuille unique qui défile) + appel RPC `submit_survey`.
 * Tous les champs obligatoires sont validés ici ; les refus métier (trop court,
 * faible qualité, déjà répondu…) sont renvoyés par la base et affichés tels quels.
 */
export default function SurveyForm({ onRecorded, onClose }: SurveyFormProps) {
  // Horodatage de l'ouverture : le serveur s'en sert pour distinguer une
  // réponse réfléchie d'un envoi instantané.
  const openedAt = useRef(Date.now());

  const [ratingMath, setRatingMath] = useState<number | null>(null);
  const [level, setLevel] = useState<SurveyLevel | null>(null);
  const [ratingCorrection, setRatingCorrection] = useState<number | null>(null);
  const [detail, setDetail] = useState<CorrectionDetail | null>(null);
  const [wants, setWants] = useState<WantKey[]>([]);
  const [wouldUse, setWouldUse] = useState<WouldUse | null>(null);
  const [improve, setImprove] = useState('');
  const [role, setRole] = useState<DeclaredRole | null>(null);
  const [contact, setContact] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [final, setFinal] = useState<FinalResult | null>(null);

  const toggleWant = (key: WantKey) => {
    setWants((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    if (!ratingMath || !level || !ratingCorrection || !detail || !wouldUse) {
      setError(fr.survey.required);
      return;
    }
    const text = improve.trim();
    if (text.length < MIN_IMPROVE) {
      setError(fr.survey.improveMin);
      return;
    }

    setSubmitting(true);
    setError(null);
    const elapsed = Math.max(0, Math.floor((Date.now() - openedAt.current) / 1000));

    try {
      const { data, error: rpcError } = await supabase.rpc('submit_survey', {
        p_rating_math: ratingMath,
        p_level: level,
        p_rating_correction: ratingCorrection,
        p_correction_detail: detail,
        p_correction_wants: wants,
        p_would_use: wouldUse,
        p_role: role,
        p_improve: text,
        p_contact: contact.trim() ? contact.trim() : null,
        p_elapsed_seconds: elapsed,
      });

      if (rpcError) {
        setError(fr.survey.results.generic);
        return;
      }

      const result = typeof data === 'string' ? data.trim() : 'generic';

      if ((FINAL_RESULTS as readonly string[]).includes(result)) {
        setFinal(result as FinalResult);
        onRecorded();
        return;
      }
      if ((SOFT_ERRORS as readonly string[]).includes(result)) {
        setError(fr.survey.results[result as SoftError]);
        return;
      }
      setError(fr.survey.results.generic);
    } catch {
      setError(fr.survey.results.generic);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center">
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-slate-900/50"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={fr.survey.title}
        className="relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl lg:max-h-[88dvh] lg:max-w-lg lg:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <h2 className="min-w-0 text-sm font-semibold text-slate-900">{fr.survey.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={fr.common.close}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">
          {final ? (
            <div className="py-10 text-center">
              <p className="text-4xl" aria-hidden="true">
                {final === 'already_done' ? '👍' : '🎉'}
              </p>
              <p className="mt-3 text-base font-semibold text-slate-900">
                {fr.survey.results[final]}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="tap mt-6 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
              >
                {fr.survey.close}
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <p className="text-xs leading-relaxed text-slate-500">{fr.survey.body}</p>

              <fieldset className="mt-4">
                <legend className="text-sm font-medium text-slate-800">{fr.survey.qMath}</legend>
                <Stars value={ratingMath} onChange={setRatingMath} label={fr.survey.qMath} />
              </fieldset>

              <fieldset className="mt-5">
                <legend className="text-sm font-medium text-slate-800">{fr.survey.qLevel}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {LEVELS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={level === key}
                      onClick={() => setLevel(key)}
                      className={`${chip} ${level === key ? chipOn : chipOff}`}
                    >
                      {fr.survey.levels[key]}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="mt-5">
                <legend className="text-sm font-medium text-slate-800">
                  {fr.survey.qCorrection}
                </legend>
                <Stars
                  value={ratingCorrection}
                  onChange={setRatingCorrection}
                  label={fr.survey.qCorrection}
                />
              </fieldset>

              <fieldset className="mt-5">
                <legend className="text-sm font-medium text-slate-800">{fr.survey.qDetail}</legend>
                <div className="mt-2 space-y-2">
                  {DETAILS.map((key) => {
                    const selected = detail === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setDetail(key)}
                        className={`tap flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                          selected
                            ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-300'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            selected ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                          }`}
                        >
                          {selected && <span className="h-2 w-2 rounded-full bg-white" />}
                        </span>
                        <span className="text-sm leading-snug text-slate-700">
                          {fr.survey.details[key].text}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="mt-5">
                <legend className="text-sm font-medium text-slate-800">{fr.survey.qWants}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {WANTS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={wants.includes(key)}
                      onClick={() => toggleWant(key)}
                      className={`${chip} ${wants.includes(key) ? chipOn : chipOff}`}
                    >
                      {wants.includes(key) ? '✓ ' : ''}
                      {fr.survey.wants[key]}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="mt-5">
                <legend className="text-sm font-medium text-slate-800">
                  {fr.survey.qWouldUse}
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {WOULD_USE.map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={wouldUse === key}
                      onClick={() => setWouldUse(key)}
                      className={`${chip} ${wouldUse === key ? chipOn : chipOff}`}
                    >
                      {fr.survey.wouldUse[key]}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="mt-5">
                <label htmlFor="survey-improve" className="block text-sm font-medium text-slate-800">
                  {fr.survey.qImprove}
                </label>
                <textarea
                  id="survey-improve"
                  value={improve}
                  onChange={(event) => {
                    setImprove(event.target.value);
                    if (error) setError(null);
                  }}
                  maxLength={MAX_IMPROVE}
                  rows={4}
                  placeholder={fr.survey.improvePlaceholder}
                  aria-describedby="survey-improve-counter"
                  className="mt-2 w-full resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
                <div className="mt-1 flex items-start justify-between gap-2">
                  <span
                    id="survey-improve-counter"
                    aria-live="polite"
                    className="min-w-0 text-[11px] leading-snug text-amber-600"
                  >
                    {improve.trim().length >= MIN_IMPROVE ? '' : fr.survey.improveMin}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[11px] text-slate-400">
                    {fr.survey.improveCounter(improve.length, MAX_IMPROVE)}
                  </span>
                </div>
              </div>

              <fieldset className="mt-5">
                <legend className="text-sm font-medium text-slate-800">{fr.survey.qRole}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ROLES.map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={role === key}
                      onClick={() => setRole((prev) => (prev === key ? null : key))}
                      className={`${chip} ${role === key ? chipOn : chipOff}`}
                    >
                      {fr.survey.roles[key]}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="mt-5">
                <label htmlFor="survey-contact" className="block text-sm font-medium text-slate-800">
                  {fr.survey.contact}
                </label>
                <input
                  id="survey-contact"
                  type="text"
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                  maxLength={120}
                  autoComplete="off"
                  placeholder={fr.survey.contactPlaceholder}
                  className="mt-2 h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              {error && (
                <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="tap mt-5 flex w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-indigo-300"
              >
                {submitting ? fr.survey.submitting : fr.survey.submit}
              </button>

              <p className="mt-3 text-center text-[11px] text-slate-400">{fr.survey.privacy}</p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
