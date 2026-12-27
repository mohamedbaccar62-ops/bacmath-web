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

-- Ignore late workflow updates after completion, cancellation or timeout.
create function public.protect_final_jobs() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.status in ('done', 'error') then
    return null;
  end if;
  return new;
end $$;

create trigger protect_final_jobs before update on public.jobs
  for each row execute function public.protect_final_jobs();

-- Supabase Cron. The existing jobs_refund trigger returns the credit.
create extension if not exists pg_cron;
select cron.schedule('expire-jobs', '* * * * *', $job$
  update public.jobs
     set status = 'error', error = 'timeout', finished_at = now()
   where status not in ('done', 'error')
     and created_at < now() - interval '15 minutes'
$job$);
