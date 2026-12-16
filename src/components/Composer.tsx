import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp, Check, LoaderPinwheel, Lock, SlidersHorizontal } from 'lucide-react';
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
} from '@/lib/constants';
import { fr } from '@/lib/fr';
import { buildPrompt } from '@/lib/promptBuilder';
import type { Role } from '@/lib/types';
import { useActiveJobCancel } from '@/hooks/useJob';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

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

const AUTO = 'auto';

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

  /* ---------- Boutons d'envoi / d'arrêt ---------- */

  const sendOrStopButton = (variant: 'mobile' | 'desktop') =>
    hasActiveJob ? (
      <Button
        type="button"
        variant="stop"
        size="icon"
        onClick={() => void cancel()}
        disabled={cancelling}
        title={fr.composer.stopHint}
        aria-label={fr.composer.stop}
        className={cn('shrink-0 rounded-full', variant === 'desktop' && 'h-11 w-11')}
      >
        <span aria-hidden="true" className="block h-3.5 w-3.5 rounded-[3px] bg-current" />
      </Button>
    ) : (
      <Button
        type="submit"
        size="icon"
        disabled={disabled}
        aria-label={fr.composer.send}
        title={fr.composer.sendHint}
        className={cn('shrink-0 rounded-full', variant === 'desktop' && 'h-11 w-11')}
      >
        {sending || pending ? (
          <LoaderPinwheel aria-hidden="true" className="animate-spin" />
        ) : (
          <ArrowUp aria-hidden="true" />
        )}
      </Button>
    );

  /* ---------- Champs partagés (desktop inline / feuille mobile) ---------- */

  const typeChips = (idPrefix: string) => (
    <div
      className={cn(
        idPrefix === 'mobile'
          ? '-mx-4 flex gap-2 overflow-x-auto px-4 pb-1'
          : 'flex flex-wrap gap-1.5',
      )}
      role="group"
      aria-label={fr.composer.type}
    >
      {DOCUMENT_TYPES.map((option) => {
        const locked = !isProf && option !== 'Exercice';
        const selected = type === option;
        return (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={selected ? 'default' : 'outline'}
            disabled={locked}
            aria-pressed={selected}
            title={locked ? fr.composer.lockTooltip : undefined}
            onClick={() => selectType(option)}
            className={cn(
              'shrink-0',
              locked && 'cursor-not-allowed border-border bg-muted text-muted-foreground opacity-60',
            )}
          >
            {locked && <Lock aria-hidden="true" className="h-3.5 w-3.5" />}
            {option}
          </Button>
        );
      })}
    </div>
  );

  const chapterField = (idPrefix: string) =>
    isExam ? (
      <div>
        <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
          {fr.composer.chapters}
        </span>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={chapters.length === 0 ? 'secondary' : 'outline'}
            aria-pressed={chapters.length === 0}
            onClick={() => setChapters([])}
            className={cn('shrink-0', chapters.length === 0 && 'border-primary/30 font-semibold')}
          >
            {fr.composer.auto}
          </Button>
          {CHAPTERS.map((chapter) => {
            const selected = chapters.includes(chapter);
            return (
              <Button
                key={chapter}
                type="button"
                size="sm"
                variant={selected ? 'secondary' : 'outline'}
                aria-pressed={selected}
                onClick={() => toggleChapter(chapter)}
                className={cn('shrink-0', selected && 'border-primary/30 font-semibold')}
              >
                {selected && <Check aria-hidden="true" className="h-3.5 w-3.5" />}
                {chapter}
              </Button>
            );
          })}
        </div>
      </div>
    ) : (
      <div className="space-y-1.5">
        <label
          htmlFor={`${idPrefix}-chapter`}
          className="block text-xs font-medium text-muted-foreground"
        >
          {fr.composer.chapter}
        </label>
        <Select
          value={chapters[0] ?? AUTO}
          onValueChange={(value) =>
            setChapters(value && value !== AUTO ? [value as Chapter] : [])
          }
        >
          <SelectTrigger id={`${idPrefix}-chapter`} aria-label={fr.composer.chapter}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={AUTO}>{fr.composer.auto}</SelectItem>
            {CHAPTERS.map((chapter) => (
              <SelectItem key={chapter} value={chapter}>
                {chapter}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );

  const difficultyField = (idPrefix: string) => (
    <div className="space-y-1.5">
      <label
        htmlFor={`${idPrefix}-difficulty`}
        className="block text-xs font-medium text-muted-foreground"
      >
        {fr.composer.difficulty}
      </label>
      <Select
        value={difficulty ?? AUTO}
        onValueChange={(value) => setDifficulty(value === AUTO ? null : (value as Difficulty))}
      >
        <SelectTrigger id={`${idPrefix}-difficulty`} aria-label={fr.composer.difficulty}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUTO}>{fr.composer.auto}</SelectItem>
          {DIFFICULTIES.map((level) => (
            <SelectItem key={level} value={level}>
              {level}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  const pointsField = (idPrefix: string) => (
    <div className="space-y-1.5">
      <label
        htmlFor={`${idPrefix}-points`}
        className="block text-xs font-medium text-muted-foreground"
      >
        {fr.composer.points}
      </label>
      <Select
        value={points === null ? AUTO : String(points)}
        onValueChange={(value) => setPoints(value === AUTO ? null : Number(value))}
      >
        <SelectTrigger id={`${idPrefix}-points`} aria-label={fr.composer.points}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUTO}>{fr.composer.auto}</SelectItem>
          {pointsChoices.map((value) => (
            <SelectItem key={value} value={String(value)}>
              {value}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  const solutionSwitch = (idPrefix: string) => (
    <div className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3">
      <label
        htmlFor={`${idPrefix}-solution`}
        className="cursor-pointer text-sm font-medium text-foreground"
      >
        {fr.composer.withSolution}
      </label>
      <Switch
        id={`${idPrefix}-solution`}
        checked={withSolution}
        onCheckedChange={setWithSolution}
      />
    </div>
  );

  return (
    <>
      {/* ---------- Desktop : options inline ---------- */}
      <form onSubmit={submit} className="hidden lg:block">
        <Card className="p-3.5 shadow-soft">
          {typeChips('desktop')}

          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className={cn(isExam ? 'w-full' : 'min-w-[150px] flex-1')}>
              {chapterField('desktop')}
            </div>
            <div className="w-[140px]">{difficultyField('desktop')}</div>
            <div className="w-[88px]">{pointsField('desktop')}</div>
            <div className="w-[230px]">{solutionSwitch('desktop')}</div>
          </div>

          <Textarea
            value={freeText}
            onChange={(event) => setFreeText(event.target.value)}
            onKeyDown={onKeyDown}
            maxLength={MAX_PROMPT_LENGTH}
            rows={2}
            placeholder={fr.composer.placeholder}
            aria-label={fr.composer.placeholder}
            className="mt-2.5 min-h-[72px] resize-y text-sm"
          />

          <div className="mt-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <span
                className={cn(
                  'block text-[11px] tabular-nums',
                  tooLong ? 'font-medium text-red-600' : 'text-muted-foreground',
                )}
                aria-live="polite"
              >
                {fr.composer.counter(prompt.length, MAX_PROMPT_LENGTH)}
              </span>
              {tooLong && <p className="text-xs text-red-600">{fr.composer.tooLong}</p>}
              {hasActiveJob && !tooLong && (
                <p className="text-xs font-medium text-amber-600">{fr.composer.activeJob}</p>
              )}
              <p className="text-[11px] text-muted-foreground">{fr.composer.sendHint}</p>
            </div>
            {sendOrStopButton('desktop')}
          </div>
        </Card>
      </form>

      {/* ---------- Mobile : une ligne repliée + feuille d'options ---------- */}
      <form onSubmit={submit} className="lg:hidden">
        {hasActiveJob && !tooLong && (
          <p className="mb-1.5 text-xs font-medium text-amber-600">{fr.composer.activeJob}</p>
        )}

        <div className="flex items-end gap-2 rounded-2xl border border-border bg-card p-2 shadow-soft">
          <Button
            type="button"
            variant="outline"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            aria-label={fr.composer.options}
            className="relative shrink-0 gap-1.5 px-3"
          >
            <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
            <span className="text-xs font-semibold">{fr.composer.options}</span>
            {hasCustomOptions && (
              <span
                aria-hidden="true"
                className="absolute end-0 top-0 h-2 w-2 rounded-full bg-primary ring-2 ring-card"
              />
            )}
          </Button>

          <Textarea
            ref={textareaRef}
            value={freeText}
            onChange={(event) => setFreeText(event.target.value)}
            onKeyDown={onKeyDown}
            maxLength={MAX_PROMPT_LENGTH}
            rows={1}
            placeholder={fr.composer.placeholderMobile}
            aria-label={fr.composer.placeholderMobile}
            className="block min-h-[44px] w-full min-w-0 flex-1 resize-none rounded-lg px-3 py-2.5 text-base leading-6"
          />

          {sendOrStopButton('mobile')}
        </div>

        {tooLong && <p className="mt-1 text-xs text-red-600">{fr.composer.tooLong}</p>}
        {freeText.length > COUNTER_FROM && (
          <p
            className="mt-1 text-end text-[11px] tabular-nums text-muted-foreground"
            aria-live="polite"
          >
            {fr.composer.counter(prompt.length, MAX_PROMPT_LENGTH)}
          </p>
        )}
      </form>

      {/* ---------- Feuille d'options (mobile) ---------- */}
      <Drawer open={sheetOpen} onOpenChange={setSheetOpen}>
        <DrawerContent className="lg:hidden">
          <DrawerHeader className="shrink-0 pb-2 pt-1">
            <DrawerTitle className="text-base">{fr.composer.options}</DrawerTitle>
          </DrawerHeader>

          <div className="scrollbar-quiet min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4 pt-1">
            {typeChips('mobile')}

            {chapterField('mobile')}

            <div className="grid grid-cols-2 gap-3">
              {difficultyField('mobile')}
              {pointsField('mobile')}
            </div>

            {solutionSwitch('mobile')}

            <Button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="tap mt-1 w-full"
            >
              {fr.composer.apply}
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
