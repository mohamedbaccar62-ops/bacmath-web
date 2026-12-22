import { useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  Check,
  LoaderPinwheel,
  Sparkles,
  Star,
  ThumbsUp,
  X,
} from 'lucide-react';
import { fr } from '@/lib/fr';
import { supabase } from '@/lib/supabase';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

const MIN_IMPROVE = 20;
const MAX_IMPROVE = 1000;

const LEVELS = ['too_easy', 'right', 'too_hard'] as const;
const DETAILS = ['very_detailed', 'balanced', 'concise'] as const;
const WANTS = [
  'course_recall',
  'per_question_points',
  'common_mistakes',
  'alt_method',
  'bac_writing_tips',
  'result_check',
] as const;
const WOULD_USE = ['yes', 'maybe', 'no'] as const;
const ROLES = ['student', 'teacher'] as const;

type DeclaredRole = (typeof ROLES)[number];
type WantKey = (typeof WANTS)[number];

const FINAL_RESULTS = ['ok', 'pending', 'already_done'] as const;
type FinalResult = (typeof FINAL_RESULTS)[number];

const SOFT_ERRORS = ['not_eligible', 'too_short', 'low_quality', 'invalid'] as const;
type SoftError = (typeof SOFT_ERRORS)[number];

const requiredMessage = fr.survey.required;

const surveySchema = z.object({
  ratingMath: z
    .number()
    .nullable()
    .refine((value) => value !== null, { message: requiredMessage }),
  level: z.enum(LEVELS).nullable().refine((value) => value !== null, { message: requiredMessage }),
  ratingCorrection: z
    .number()
    .nullable()
    .refine((value) => value !== null, { message: requiredMessage }),
  detail: z
    .enum(DETAILS)
    .nullable()
    .refine((value) => value !== null, { message: requiredMessage }),
  wants: z.array(z.enum(WANTS)),
  wouldUse: z
    .enum(WOULD_USE)
    .nullable()
    .refine((value) => value !== null, { message: requiredMessage }),
  improve: z.string().trim().min(MIN_IMPROVE, { message: fr.survey.improveMin }),
  role: z.enum(ROLES).nullable(),
  contact: z.string().max(120),
});

type SurveyInput = z.input<typeof surveySchema>;
type SurveyValues = z.output<typeof surveySchema>;

function moveRadio(event: React.KeyboardEvent<HTMLDivElement>) {
  const { key, currentTarget } = event;
  const rtl = currentTarget.matches(':dir(rtl)');
  const next = key === 'ArrowDown' || key === (rtl ? 'ArrowLeft' : 'ArrowRight');
  if (!next && key !== 'ArrowUp' && key !== (rtl ? 'ArrowRight' : 'ArrowLeft')) return;
  event.preventDefault();
  const items = Array.from(currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
  const index = items.indexOf(event.target as HTMLButtonElement);
  const item = items[(index + (next ? 1 : -1) + items.length) % items.length];
  item.focus();
  item.click();
}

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
    <div role="radiogroup" onKeyDown={moveRadio} aria-label={label} className="mt-2 flex gap-1.5">
      {[1, 2, 3, 4, 5].map((n) => {
        const active = value !== null && n <= value;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            tabIndex={(value ?? 1) === n ? 0 : -1}
            aria-label={fr.survey.starLabel(n)}
            onClick={() => onChange(n)}
            className={cn(
              'flex h-11 w-11 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              active
                ? 'border-primary bg-secondary text-primary'
                : 'border-border bg-card text-muted-foreground hover:bg-secondary',
            )}
          >
            <Star
              aria-hidden="true"
              className={cn('h-5 w-5', active && 'fill-current')}
            />
          </button>
        );
      })}
    </div>
  );
}

const chipSelected = 'border-primary/30 bg-secondary font-semibold text-secondary-foreground';

interface SurveyFormProps {
  /** Appelé quand la réponse est enregistrée (crédits à rafraîchir, carte à cacher). */
  onRecorded: () => void;
  onClose: () => void;
}

/**
 * Formulaire d'enquête (feuille unique qui défile) + appel RPC `submit_survey`.
 * Tous les champs obligatoires sont validés par zod ; les refus métier (trop court,
 * faible qualité, déjà répondu…) sont renvoyés par la base et affichés tels quels.
 */
export default function SurveyForm({ onRecorded, onClose }: SurveyFormProps) {
  // Horodatage de l'ouverture : le serveur s'en sert pour distinguer une
  // réponse réfléchie d'un envoi instantané.
  const openedAt = useRef(Date.now());
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const [final, setFinal] = useState<FinalResult | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SurveyInput, unknown, SurveyValues>({
    resolver: zodResolver(surveySchema),
    defaultValues: {
      ratingMath: null,
      level: null,
      ratingCorrection: null,
      detail: null,
      wants: [],
      wouldUse: null,
      improve: '',
      role: null,
      contact: '',
    },
  });

  const values = watch();
  const improveText = values.improve ?? '';

  const answeredCount = useMemo(() => {
    const filled = [values.ratingMath, values.level, values.ratingCorrection, values.detail, values.wouldUse]
      .filter(Boolean).length;
    const improveOk = improveText.trim().length >= MIN_IMPROVE ? 1 : 0;
    return filled + improveOk;
  }, [
    values.ratingMath,
    values.level,
    values.ratingCorrection,
    values.detail,
    values.wouldUse,
    improveText,
  ]);
  const progress = Math.round((answeredCount / 6) * 100);

  const toggleWant = (key: WantKey) => {
    const current = values.wants ?? [];
    setValue(
      'wants',
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
      { shouldValidate: true },
    );
  };

  const submit = async (data: SurveyValues) => {
    if (isSubmitting) return;

    const { ratingMath, level, ratingCorrection, detail, wouldUse } = data;
    if (!ratingMath || !level || !ratingCorrection || !detail || !wouldUse) {
      setServerError(fr.survey.required);
      return;
    }

    const text = data.improve.trim();
    if (text.length < MIN_IMPROVE) {
      setServerError(fr.survey.improveMin);
      return;
    }

    setServerError(null);
    const elapsed = Math.max(0, Math.floor((Date.now() - openedAt.current) / 1000));

    try {
      const { data: result, error: rpcError } = await supabase.rpc('submit_survey', {
        p_rating_math: ratingMath,
        p_level: level,
        p_rating_correction: ratingCorrection,
        p_correction_detail: detail,
        p_correction_wants: data.wants ?? [],
        p_would_use: wouldUse,
        p_role: data.role,
        p_improve: text,
        p_contact: data.contact.trim() ? data.contact.trim() : null,
        p_elapsed_seconds: elapsed,
      });

      if (rpcError) {
        setServerError(fr.survey.results.generic);
        return;
      }

      const value = typeof result === 'string' ? result.trim() : 'generic';

      if ((FINAL_RESULTS as readonly string[]).includes(value)) {
        const finalResult = value as FinalResult;
        setFinal(finalResult);
        if (finalResult === 'ok' || finalResult === 'pending') {
          toast.success(fr.survey.results[finalResult]);
        }
        onRecorded();
        return;
      }
      if ((SOFT_ERRORS as readonly string[]).includes(value)) {
        setServerError(fr.survey.results[value as SoftError]);
        return;
      }
      setServerError(fr.survey.results.generic);
    } catch {
      setServerError(fr.survey.results.generic);
    }
  };

  const showRequired = Object.entries(errors).some(
    ([key, error]) => key !== 'improve' && Boolean(error),
  );

  const body = final ? (
    <div role="status" className="py-8 text-center">
      <span
        aria-hidden="true"
        className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-primary"
      >
        {final === 'already_done' ? (
          <ThumbsUp className="h-6 w-6" />
        ) : (
          <Sparkles className="h-6 w-6" />
        )}
      </span>
      <p className="mx-auto mt-4 max-w-xs text-base font-semibold leading-relaxed text-foreground">
        {fr.survey.results[final]}
      </p>
      <Button type="button" onClick={onClose} className="mt-6 min-w-32">
        {fr.survey.close}
      </Button>
    </div>
  ) : (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <p className="text-xs leading-relaxed text-muted-foreground">{fr.survey.body}</p>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold text-muted-foreground">
            {fr.survey.progress}
          </span>
          <span className="text-[11px] font-semibold tabular-nums text-primary">
            {progress}%
          </span>
        </div>
        <Progress value={progress} aria-label={fr.survey.progress} className="mt-1.5" />
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-foreground">{fr.survey.qMath}</legend>
        <Stars
          value={values.ratingMath}
          onChange={(next) => setValue('ratingMath', next, { shouldValidate: true })}
          label={fr.survey.qMath}
        />
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-foreground">{fr.survey.qLevel}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {LEVELS.map((key) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={values.level === key ? 'secondary' : 'outline'}
              aria-pressed={values.level === key}
              onClick={() => setValue('level', key, { shouldValidate: true })}
              className={cn(values.level === key && chipSelected)}
            >
              {fr.survey.levels[key]}
            </Button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-foreground">{fr.survey.qCorrection}</legend>
        <Stars
          value={values.ratingCorrection}
          onChange={(next) => setValue('ratingCorrection', next, { shouldValidate: true })}
          label={fr.survey.qCorrection}
        />
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-foreground">{fr.survey.qDetail}</legend>
        <div role="radiogroup" aria-label={fr.survey.qDetail} onKeyDown={moveRadio} className="mt-2 space-y-2">
          {DETAILS.map((key) => {
            const selected = values.detail === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={(values.detail ?? DETAILS[0]) === key ? 0 : -1}
                onClick={() => setValue('detail', key, { shouldValidate: true })}
                className={cn(
                  'tap flex w-full items-start gap-3 rounded-xl border p-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  selected
                    ? 'border-primary/40 bg-secondary'
                    : 'border-border bg-card hover:bg-muted/60',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
                    selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                  )}
                >
                  {selected && <Check className="h-3 w-3" />}
                </span>
                <span className="text-sm leading-snug text-foreground/90">
                  {fr.survey.details[key].text}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-foreground">{fr.survey.qWants}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {WANTS.map((key) => {
            const selected = (values.wants ?? []).includes(key);
            return (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={selected ? 'secondary' : 'outline'}
                aria-pressed={selected}
                onClick={() => toggleWant(key)}
                className={cn('text-xs', selected && chipSelected)}
              >
                {selected && <Check aria-hidden="true" className="h-3.5 w-3.5" />}
                {fr.survey.wants[key]}
              </Button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-foreground">{fr.survey.qWouldUse}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {WOULD_USE.map((key) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={values.wouldUse === key ? 'secondary' : 'outline'}
              aria-pressed={values.wouldUse === key}
              onClick={() => setValue('wouldUse', key, { shouldValidate: true })}
              className={cn(values.wouldUse === key && chipSelected)}
            >
              {fr.survey.wouldUse[key]}
            </Button>
          ))}
        </div>
      </fieldset>

      <div className="mt-5">
        <label htmlFor="survey-improve" className="block text-sm font-semibold text-foreground">
          {fr.survey.qImprove}
        </label>
        <Textarea
          id="survey-improve"
          {...register('improve')}
          maxLength={MAX_IMPROVE}
          rows={4}
          placeholder={fr.survey.improvePlaceholder}
          aria-invalid={Boolean(errors.improve)}
          aria-describedby="survey-improve-counter survey-improve-error"
          className="mt-2 min-h-[104px] resize-y leading-relaxed"
        />
        <div className="mt-1 flex items-start justify-between gap-2">
          <span
            id="survey-improve-error"
            aria-live="polite"
            className={cn(
              'min-w-0 text-[11px] leading-snug',
              errors.improve ? 'font-semibold text-red-700' : 'text-muted-foreground',
            )}
          >
            {errors.improve?.message ?? fr.survey.improveMin}
          </span>
          <span
            id="survey-improve-counter"
            className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-muted-foreground"
          >
            {fr.survey.improveCounter(improveText.length, MAX_IMPROVE)}
          </span>
        </div>
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-foreground">{fr.survey.qRole}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {ROLES.map((key) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={values.role === key ? 'secondary' : 'outline'}
              aria-pressed={values.role === key}
              onClick={() =>
                setValue('role', values.role === key ? null : (key as DeclaredRole), {
                  shouldValidate: true,
                })
              }
              className={cn(values.role === key && chipSelected)}
            >
              {fr.survey.roles[key]}
            </Button>
          ))}
        </div>
      </fieldset>

      <div className="mt-5">
        <label htmlFor="survey-contact" className="block text-sm font-semibold text-foreground">
          {fr.survey.contact}
        </label>
        <Input
          id="survey-contact"
          type="text"
          autoComplete="off"
          maxLength={120}
          placeholder={fr.survey.contactPlaceholder}
          {...register('contact')}
          className="mt-2"
        />
      </div>

      {(showRequired || serverError) && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700"
        >
          {serverError ?? fr.survey.required}
        </p>
      )}

      <Button type="submit" disabled={isSubmitting} className="mt-5 w-full">
        {isSubmitting && <LoaderPinwheel aria-hidden="true" className="animate-spin" />}
        {isSubmitting ? fr.survey.submitting : fr.survey.submit}
      </Button>

      <p className="mt-3 text-center text-[11px] text-muted-foreground">{fr.survey.privacy}</p>
    </form>
  );

  if (isDesktop) {
    return (
      <Dialog open onOpenChange={(next) => !next && onClose()}>
        <DialogContent
          closeLabel={fr.survey.close}
          className="max-h-[88dvh] overflow-y-auto scrollbar-quiet"
        >
          <DialogHeader>
            <DialogTitle>{fr.survey.title}</DialogTitle>
            <DialogDescription className="sr-only">{fr.survey.body}</DialogDescription>
          </DialogHeader>
          {body}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer autoFocus open onOpenChange={(next) => !next && onClose()}>
      <DrawerContent className="lg:hidden">
        <DrawerHeader className="relative shrink-0 px-14 pb-2">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="absolute end-2 top-1"
            aria-label={fr.common.close}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
          <DrawerTitle>{fr.survey.title}</DrawerTitle>
          <DrawerDescription className="sr-only">{fr.survey.body}</DrawerDescription>
        </DrawerHeader>
        <div className="scrollbar-quiet min-h-0 flex-1 overflow-y-auto px-4 pb-4">{body}</div>
      </DrawerContent>
    </Drawer>
  );
}
