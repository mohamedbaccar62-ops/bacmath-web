-- Run on a disposable local database with the application schema and cron.job.
begin;
do $test$
declare
  student uuid := gen_random_uuid();
  job uuid;
  expire_sql text;
  stage text;
begin
  select command into strict expire_sql from cron.job
    where jobname = 'expire-jobs' and schedule = '* * * * *' and active;
  insert into auth.users(id) values (student);
  foreach stage in array array['queued','searching','writing','reviewing','compiling'] loop
    job := public.start_job(student, null, 'Test de génération');
    update public.jobs set status = stage, created_at = now() - interval '14 minutes' where id = job;
    execute expire_sql;
    assert (select status = stage from public.jobs where id = job);
    assert (select credits = 2 from public.profiles where id = student);
    update public.jobs set created_at = now() - interval '16 minutes' where id = job;
    execute expire_sql;
    execute expire_sql;
    update public.jobs set status = 'done', pdf_url = 'late' where id = job;
    update public.jobs set status = 'error', error = 'cancelled' where id = job;
    assert (select status = 'error' and error = 'timeout' and finished_at is not null
            and pdf_url is null from public.jobs where id = job);
    assert (select credits = 3 from public.profiles where id = student);
  end loop;
  job := public.start_job(student, null, 'Document terminé');
  update public.jobs set status = 'done', created_at = now() - interval '1 day' where id = job;
  execute expire_sql;
  assert (select status = 'done' from public.jobs where id = job);
  assert (select credits = 2 from public.profiles where id = student);
end $test$;
rollback;
