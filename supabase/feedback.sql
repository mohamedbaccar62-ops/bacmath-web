-- ============================================================================
-- Feedback : avis par document (job_feedback) + enquête avec récompense.
-- À exécuter dans le SQL editor Supabase, après supabase/schema.sql.
-- ============================================================================

create table if not exists job_feedback (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  rating smallint not null check (rating in (-1, 1)),
  reason text check (reason in (
    'wrong_math',
    'unclear_correction',
    'correction_too_short',
    'correction_too_long',
    'too_easy',
    'too_hard',
    'bad_figure',
    'other'
  )),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  unique (job_id, user_id)
);

create index if not exists job_feedback_job_idx on job_feedback (job_id);
create index if not exists job_feedback_user_idx on job_feedback (user_id, created_at desc);

create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users on delete cascade,
  rating_math smallint not null check (rating_math between 1 and 5),
  level text not null check (level in ('too_easy', 'right', 'too_hard')),
  rating_correction smallint not null check (rating_correction between 1 and 5),
  correction_detail text not null check (correction_detail in ('very_detailed', 'balanced', 'concise')),
  correction_wants text[] not null default '{}',
  would_use text not null check (would_use in ('yes', 'maybe', 'no')),
  role_declared text check (role_declared in ('student', 'teacher')),
  improve text not null,
  contact text,
  elapsed_seconds int not null default 0,
  -- 'approved' : crédits déjà versés. 'pending' : à vérifier, versement sous 24 h.
  status text not null default 'pending' check (status in ('pending', 'approved')),
  created_at timestamptz not null default now()
);

alter table job_feedback enable row level security;
alter table feedback enable row level security;

-- Chacun ne voit que ses propres avis ; l'écriture passe par la RPC ci-dessous
-- (ou par un insert direct, contrôlé par le job possédé).
drop policy if exists "own job feedback select" on job_feedback;
create policy "own job feedback select" on job_feedback
  for select using (auth.uid() = user_id);

drop policy if exists "own job feedback insert" on job_feedback;
create policy "own job feedback insert" on job_feedback
  for insert with check (
    auth.uid() = user_id
    and exists (select 1 from jobs where jobs.id = job_id and jobs.user_id = auth.uid())
  );

drop policy if exists "own feedback select" on feedback;
create policy "own feedback select" on feedback
  for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Enquête : validation, anti-spam, et versement des 3 crédits en une fois.
-- Renvoie un code texte lu par le front :
--   ok | pending | already_done | not_eligible | too_short | low_quality | invalid
-- ---------------------------------------------------------------------------
create or replace function submit_survey(
  p_rating_math int,
  p_level text,
  p_rating_correction int,
  p_correction_detail text,
  p_correction_wants text[],
  p_would_use text,
  p_role text,
  p_improve text,
  p_contact text,
  p_elapsed_seconds int
) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_improve text := btrim(coalesce(p_improve, ''));
  v_wants text[] := coalesce(p_correction_wants, '{}');
  v_words int;
  v_approved boolean;
begin
  if v_user is null then return 'invalid'; end if;

  if p_rating_math is null or p_rating_math not between 1 and 5 then return 'invalid'; end if;
  if p_rating_correction is null or p_rating_correction not between 1 and 5 then return 'invalid'; end if;
  if p_level is null or p_level not in ('too_easy', 'right', 'too_hard') then return 'invalid'; end if;
  if p_correction_detail is null
     or p_correction_detail not in ('very_detailed', 'balanced', 'concise') then
    return 'invalid';
  end if;
  if p_would_use is null or p_would_use not in ('yes', 'maybe', 'no') then return 'invalid'; end if;
  if p_role is not null and p_role not in ('student', 'teacher') then return 'invalid'; end if;
  if exists (
    select 1 from unnest(v_wants) as k
    where k not in (
      'course_recall', 'per_question_points', 'common_mistakes',
      'alt_method', 'bac_writing_tips', 'result_check'
    )
  ) then
    return 'invalid';
  end if;

  if char_length(v_improve) < 20 then return 'too_short'; end if;
  if char_length(v_improve) > 4000 then return 'invalid'; end if;

  if exists (select 1 from feedback where user_id = v_user) then return 'already_done'; end if;

  if (select count(*) from jobs where user_id = v_user and status = 'done') < 2 then
    return 'not_eligible';
  end if;

  -- Trop court ou répétitif (« rien », « ok ok ok ») : on ne paie pas.
  select count(distinct w) into v_words
  from regexp_split_to_table(lower(v_improve), '[^[:alpha:]]+') as w
  where char_length(w) >= 3;

  if char_length(regexp_replace(v_improve, '\s+', '', 'g')) < 15
     or coalesce(v_words, 0) < 4 then
    return 'low_quality';
  end if;

  -- Réponse réfléchie (au moins ~25 s dans le formulaire) : crédits immédiats,
  -- sinon vérification manuelle et versement sous 24 h.
  v_approved := coalesce(p_elapsed_seconds, 0) >= 25;

  insert into feedback (
    user_id, rating_math, level, rating_correction, correction_detail,
    correction_wants, would_use, role_declared, improve, contact,
    elapsed_seconds, status
  ) values (
    v_user, p_rating_math, p_level, p_rating_correction, p_correction_detail,
    v_wants, p_would_use, p_role, v_improve,
    nullif(btrim(coalesce(p_contact, '')), ''),
    greatest(coalesce(p_elapsed_seconds, 0), 0),
    case when v_approved then 'approved' else 'pending' end
  )
  on conflict (user_id) do nothing;

  if not found then return 'already_done'; end if;

  if v_approved then
    update profiles set credits = credits + 3 where id = v_user;
    return 'ok';
  end if;

  return 'pending';
end $$;

revoke all on function submit_survey(int, text, int, text, text[], text, text, text, text, int)
  from public, anon;
grant execute on function submit_survey(int, text, int, text, text[], text, text, text, text, int)
  to authenticated;
