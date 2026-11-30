# PLAN.md — BacMath AI (web app)

## 0. Goal
Chat-style website where Tunisian Bac students/professors ask for math exercises/exams (Sciences Expérimentales).
Each request is an ASYNC JOB: the backend (n8n, already built) generates a LaTeX document, reviews it, compiles a PDF and returns a PDF URL.
The browser NEVER talks to n8n. Flow:

Browser (React SPA) → Supabase Edge Function `generate` → n8n webhook → n8n updates table `jobs` (status, chat, pdf_url) → browser sees changes via Supabase Realtime.

## 1. Defaults (edit here if needed)
- Auth: email + password (Supabase Auth). Google login = later, not now.
- New user: role `student`, 3 free credits. 1 generation = 1 credit. Failed job = automatic refund (DB trigger).
- Student plan (9 DT/month) = 30 credits, single exercises only. Prof plan = full exams, variants, .tex download. Credits/plans are changed MANUALLY by the admin in the Supabase table editor (beta). No online payment yet.
- UI language: French only. Keep all strings in `src/lib/fr.ts` so Arabic/RTL can be added later.
- Limits: 1 active job per user, 2 active jobs globally (server is small), prompt max 1500 chars.

## 2. Rules for the coding agent (IMPORTANT)
1. Do ONLY the phase requested. Do not add features not listed.
2. Stack is fixed: Vite + React 18 + TypeScript (strict) + Tailwind CSS + react-router-dom + @supabase/supabase-js. No other UI library, no Redux, no Next.js.
3. Never hardcode secrets. Frontend env vars only: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Create `.env.example` and add `.env*` (except example) to `.gitignore`.
4. The service-role key and n8n secret exist ONLY in Supabase Edge Function secrets.
5. After each phase run `npm run build` and fix all errors. Then list the files you created and how to test.
6. All user-facing text in French, taken from `src/lib/fr.ts`.
7. Mobile-first, clean light theme (white/slate background, indigo accent, font Inter), rounded-xl cards, no heavy animations.
8. Handle loading, empty and error states on every screen. Never leave a blank page.

## 3. Folder structure
```
bac-app/
  PLAN.md
  .env.example
  supabase/
    schema.sql
    functions/generate/index.ts
  src/
    main.tsx  App.tsx  index.css
    lib/ supabase.ts  fr.ts  types.ts  promptBuilder.ts  constants.ts
    hooks/ useAuth.ts  useProfile.ts  useJob.ts  useConversations.ts
    pages/ Login.tsx  Chat.tsx  Account.tsx
    components/ Sidebar.tsx  MessageList.tsx  UserBubble.tsx  AssistantBubble.tsx
                StepTracker.tsx  PdfCard.tsx  Composer.tsx  CreditsBadge.tsx  ProtectedRoute.tsx
```

## 4. PHASE 1 — Database (file `supabase/schema.sql`, run in Supabase SQL editor)
```sql
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'student' check (role in ('student','prof')),
  plan text not null default 'free',
  credits int not null default 3,
  created_at timestamptz default now()
);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text,
  created_at timestamptz default now()
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  conversation_id uuid references conversations on delete cascade,
  prompt text not null,
  status text not null default 'queued'
    check (status in ('queued','searching','writing','reviewing','compiling','done','error')),
  chat text,
  pdf_url text,
  error text,
  created_at timestamptz default now(),
  finished_at timestamptz
);

create index jobs_conv_idx on jobs (conversation_id, created_at);
create index jobs_user_idx on jobs (user_id, created_at desc);

alter table profiles enable row level security;
alter table conversations enable row level security;
alter table jobs enable row level security;

create policy "own profile" on profiles for select using (auth.uid() = id);
create policy "own conversations select" on conversations for select using (auth.uid() = user_id);
create policy "own conversations insert" on conversations for insert with check (auth.uid() = user_id);
create policy "own conversations delete" on conversations for delete using (auth.uid() = user_id);
create policy "own jobs select" on jobs for select using (auth.uid() = user_id);
-- No insert/update policy on jobs/profiles: only Edge Function and n8n (service role) write.

create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Atomic: check credits + limits, create job, consume 1 credit.
create or replace function start_job(p_user uuid, p_conv uuid, p_prompt text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_credits int; v_id uuid;
begin
  select credits into v_credits from profiles where id = p_user for update;
  if v_credits is null then raise exception 'no_profile'; end if;
  if v_credits < 1 then raise exception 'no_credits'; end if;
  if exists (select 1 from jobs where user_id = p_user
             and status not in ('done','error')
             and created_at > now() - interval '15 minutes') then
    raise exception 'active_job';
  end if;
  if (select count(*) from jobs where status not in ('done','error')
      and created_at > now() - interval '15 minutes') >= 2 then
    raise exception 'busy';
  end if;
  insert into jobs (user_id, conversation_id, prompt)
    values (p_user, p_conv, p_prompt) returning id into v_id;
  update profiles set credits = credits - 1 where id = p_user;
  return v_id;
end $$;

revoke all on function start_job(uuid, uuid, text) from public, anon, authenticated;
grant execute on function start_job(uuid, uuid, text) to service_role;

-- Automatic refund when a job goes to error.
create or replace function refund_on_error() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'error' and old.status <> 'error' then
    update profiles set credits = credits + 1 where id = new.user_id;
  end if;
  return new;
end $$;

create trigger jobs_refund after update on jobs
  for each row execute function refund_on_error();

alter publication supabase_realtime add table jobs;
```
Acceptance: sign up a test user in Supabase Auth → a row appears in `profiles` with credits = 3.

## 5. PHASE 2 — Edge Function `supabase/functions/generate/index.ts`
```ts
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'unauthorized' }, 401);

    const body = await req.json();
    const prompt = String(body.prompt ?? '').trim();
    if (prompt.length < 5 || prompt.length > 1500) return json({ error: 'bad_prompt' }, 400);

    const admin = createClient(url, service);

    let convId: string | null = body.conversation_id ?? null;
    if (convId) {
      const { data } = await admin.from('conversations').select('id')
        .eq('id', convId).eq('user_id', user.id).maybeSingle();
      if (!data) return json({ error: 'bad_conversation' }, 400);
    } else {
      const { data, error } = await admin.from('conversations')
        .insert({ user_id: user.id, title: prompt.slice(0, 60) }).select('id').single();
      if (error) return json({ error: 'server' }, 500);
      convId = data.id;
    }

    const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();

    const { data: jobId, error: rpcErr } = await admin.rpc('start_job', {
      p_user: user.id, p_conv: convId, p_prompt: prompt,
    });
    if (rpcErr) {
      const m = rpcErr.message || '';
      if (m.includes('no_credits')) return json({ error: 'no_credits' }, 402);
      if (m.includes('active_job')) return json({ error: 'active_job' }, 409);
      if (m.includes('busy')) return json({ error: 'busy' }, 503);
      return json({ error: 'server' }, 500);
    }

    let ok = false;
    try {
      const r = await fetch(Deno.env.get('N8N_WEBHOOK_URL')!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Secret': Deno.env.get('N8N_WEBHOOK_SECRET')! },
        body: JSON.stringify({
          job_id: jobId, user_id: user.id, role: profile?.role ?? 'student',
          prompt, conversation_id: convId,
        }),
        signal: AbortSignal.timeout(10000),
      });
      ok = r.ok;
    } catch (_) { ok = false; }

    if (!ok) {
      await admin.from('jobs').update({
        status: 'error', error: 'n8n_unreachable', finished_at: new Date().toISOString(),
      }).eq('id', jobId); // trigger refunds the credit
      return json({ error: 'n8n_unreachable' }, 502);
    }
    return json({ job_id: jobId, conversation_id: convId });
  } catch (_) {
    return json({ error: 'server' }, 500);
  }
});
```
Deploy (done by the human, not by the agent):
```
npx supabase login
npx supabase link --project-ref <REF>
npx supabase secrets set N8N_WEBHOOK_URL=https://<host>/webhook/bac-generate N8N_WEBHOOK_SECRET=<long-random>
npx supabase functions deploy generate
```
Acceptance: calling the function with a valid user JWT returns `{job_id, conversation_id}` (or `n8n_unreachable` while n8n is not ready — in that case the credit is refunded).

## 6. n8n contract (built by the human, for reference)
- Webhook: `POST /webhook/bac-generate`, header `X-Secret` checked, responds immediately with 202.
- Body: `{ job_id, user_id, role, prompt, conversation_id }`.
- n8n updates the job via Supabase REST (`PATCH {SUPABASE_URL}/rest/v1/jobs?id=eq.{job_id}`, headers `apikey` and `Authorization: Bearer <service_role>`):
  statuses in order: `searching` → `writing` → `reviewing` → `compiling` → `done` with `{chat, pdf_url, finished_at}`.
  On any failure: `{status:'error', error:'<message>', finished_at}`.
- `chat` = short intro text only (no LaTeX, no "corrections" field).
- Memory session id = `conversation_id`.

## 7. PHASE 3 — Frontend

### 7.1 Setup
Vite React-TS, Tailwind, react-router-dom, supabase-js. `src/lib/supabase.ts` creates the client from env vars. `src/lib/types.ts`: `Profile`, `Conversation`, `Job` (status union identical to the DB check).

### 7.2 Auth
- `useAuth`: session state via `supabase.auth.getSession()` + `onAuthStateChange`.
- `/login`: one card with two tabs "Connexion" / "Inscription" (email + password, min 8 chars), French error messages, link "Mot de passe oublié" using `resetPasswordForEmail`.
- `ProtectedRoute` redirects to `/login` when no session.

### 7.3 Layout (route `/` and `/c/:conversationId`)
- Desktop: left sidebar (280px) + main column. Mobile: sidebar becomes a drawer opened by a hamburger.
- Sidebar: button "+ Nouvelle conversation", list of conversations (title, newest first, delete icon with confirm), bottom: `CreditsBadge` ("X crédits"), link "Mon compte", "Déconnexion".
- Main: header (title), scrollable `MessageList`, fixed `Composer`.
- Empty conversation: welcome screen with 3 example cards that prefill the composer.

### 7.4 Messages
A conversation is the list of its `jobs` ordered by `created_at` (no separate messages table). Each job renders:
- `UserBubble`: the job prompt (right side).
- `AssistantBubble` (left side):
  - status not `done`/`error` → `StepTracker` showing 5 steps with the current one highlighted and animated dots:
    queued "En file d'attente…", searching "Recherche dans les sujets du Bac…", writing "Rédaction du sujet…", reviewing "Vérification des calculs…", compiling "Création du PDF…". Under it: "Cela prend en général 2 à 5 minutes. Tu peux quitter cette page, le résultat restera dans ta conversation."
  - `done` → the `chat` text + `PdfCard`.
  - `error` → red card "La génération a échoué. Ton crédit a été remboursé." + button "Réessayer" (re-sends the same prompt).
- `PdfCard`: icon, title "Ton document est prêt", buttons "Télécharger le PDF" (`<a href download target=_blank>`) and "Aperçu" (toggles an `<iframe src={pdf_url}>` height 70vh). If the iframe fails, the download button still works.

### 7.5 Realtime (`useJob` / Chat page)
- Load jobs of the conversation with a select.
- For every job not in a terminal state: subscribe with `supabase.channel(...).on('postgres_changes', {event:'UPDATE', schema:'public', table:'jobs', filter:`id=eq.${id}`}, ...)` AND poll every 5 s as a fallback (Realtime can drop). Stop both when status is `done` or `error`. Clean up on unmount.
- When a job reaches a terminal state, refresh the profile credits.

### 7.6 Composer
- Controls above the textarea:
  - Type chips: "Exercice" / "Devoir" / "Examen complet". For `student` role only "Exercice" is enabled; the others are shown disabled with a lock and tooltip "Réservé aux professeurs".
  - Select "Chapitre" from `src/lib/constants.ts` (editable list: Nombres complexes, Suites numériques, Fonction logarithme, Fonction exponentielle, Calcul intégral, Probabilités, Géométrie dans l'espace).
  - Select "Difficulté": Facile / Moyen / Type Bac / Difficile.
  - Checkbox "Avec corrigé détaillé" (default on).
  - Number input "Points" (default 5 for exercise, 20 for full exam).
- Textarea for free text (optional extra instructions), max 1500 chars with counter. Enter sends, Shift+Enter newline.
- `src/lib/promptBuilder.ts` builds ONE French prompt from the controls, e.g.:
  `Génère un exercice de {chapitre} ({points} points), niveau {difficulté}, type Bac sciences expérimentales{, avec son corrigé détaillé}. {texte libre} Fournis le document en PDF.`
  For "Examen complet": `Génère un examen complet de 4 exercices type Bac sciences expérimentales ({chapitres}), barème total sur 20 points{, avec le corrigé détaillé}. ... Fournis le document en PDF.`
- Send = `supabase.functions.invoke('generate', { body: { prompt, conversation_id } })`. On success navigate to `/c/{conversation_id}` (new conversation) and add the job. Disable the send button while a job of this user is active.
- Error mapping (French toasts): `no_credits` "Tu n'as plus de crédits. Contacte-nous pour recharger.", `active_job` "Une génération est déjà en cours.", `busy` "Le serveur est occupé, réessaie dans une minute.", `n8n_unreachable` "Service momentanément indisponible. Crédit remboursé.", others "Erreur, réessaie."

### 7.7 Account page `/account`
Shows email, role badge, plan, credits, text "Pour recharger: paiement par virement/D17 puis envoie le reçu à <contact>" (contact value in `constants.ts`, placeholder), button "Changer le mot de passe", "Déconnexion".

### 7.8 Acceptance for Phase 3
1. Sign up → lands in the app with "3 crédits".
2. Send a message → new conversation appears in the sidebar, step tracker moves through steps (test by editing the job `status` manually in the Supabase table editor).
3. Set `status=done`, `pdf_url=<any public pdf>`, `chat='ok'` manually → PdfCard shows, download and preview work.
4. Set `status=error` → error card shown and credits +1.
5. Works on a 375px wide screen.
6. `npm run build` passes.

## 8. PHASE 4 — Deploy
- Cloudflare Pages: build command `npm run build`, output `dist`, env vars `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Add `public/_redirects` containing `/* /index.html 200`.
- Supabase Auth → URL configuration: set Site URL and redirect URL to the Pages URL.
- Human tasks on the server (not the agent): HTTPS in Caddy (`13-48-246-182.sslip.io` for now, real domain before launch), ports 80+443 open, port 5678 closed, only `/webhook/*` and `/files/*` exposed, `Final message` base URL switched to https.

## 9. Later (do NOT build now)
Payments with receipt upload + admin approval page, Google login, Arabic/RTL, prof features (variants, .tex download, history search), usage stats, cron for stuck jobs (status not terminal after 15 min → error).
