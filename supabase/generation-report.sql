-- Read-only. Only return aggregates, never prompts, URLs or raw compiler errors.
with windows(label, duration) as (
  values ('24h', interval '24 hours'), ('7d', interval '168 hours'), ('30d', interval '720 hours')
), classified as (
  select created_at,
    case
      when status = 'done' and pdf_url ~* '^https?://[^[:space:]]+$' then 'pdf'
      when status = 'done' then 'missing_pdf'
      when status <> 'error' and created_at < now() - interval '15 minutes' then 'overdue'
      when status <> 'error' then 'active'
      when error in ('cancelled','no_document','timeout','n8n_unreachable','generation_failed','review_failed','compile_failed') then error
      when error ~ '^(compile_failed|generation_failed):(http_[45][0-9]{2}|[45][0-9]{2}|transport|latex|invalid_pdf|provider_error|timeout|etimedout|econnreset)$' then error
      when error ~ '^review_failed:(numbering_mismatch|difficulty_mismatch|repeated_exercise|incorrect_complex_quotient|undefined_complex_quotient|incorrect_exponential_derivative|incorrect_exponential_extremum|impossible_exponential_root|incorrect_squared_root|review_refused|missing_solution|missing_document|provider_error|provider_timeout_or_busy|incomplete_review|invalid_edit|incomplete_edit|ambiguous_edit|overlapping_edits|changed_headings|figure_modified|invalid_latex|broken_list|unfinished_list|invalid_exercise_score|invalid_quarter_points|unknown_marks|solution_score_mismatch|different_marking_schemes|missing_or_excessive_marks|score_discrepancy_over_one_point|cannot_allocate_marks|invalid_mark_total|invalid_exercise_heading|missing_correction|single_exercise_required|exam_total|requested_total_mismatch)(:regenerated)?$' then error
      when error like 'review_failed:%' then 'review_failed'
      when error like 'keys: %' or error like 'l.%: %' then 'compile_failed'
      else 'other'
    end as outcome,
    case when finished_at >= created_at then extract(epoch from finished_at - created_at) end as seconds
  from public.jobs
  where created_at between now() - interval '720 hours' and now()
), samples as (
  select w.*, j.outcome, j.seconds,
    j.outcome not in ('pdf','active','overdue','cancelled') as failed
  from windows w left join classified j on j.created_at >= now() - w.duration
), totals as (
  select label, duration, count(outcome) as jobs,
    count(*) filter (where outcome = 'pdf') as pdf,
    count(*) filter (where failed) as failures,
    count(*) filter (where outcome = 'cancelled') as cancelled,
    count(*) filter (where outcome = 'active') as active,
    count(*) filter (where outcome = 'overdue') as overdue,
    count(seconds) filter (where outcome = 'pdf') as timed,
    percentile_cont(array[0.5,0.95]) within group (order by seconds::double precision)
      filter (where outcome = 'pdf') as latency
  from samples group by label, duration
), reasons as (
  select label, outcome, count(*) as n from samples where failed group by label, outcome
)
select label as period, jobs, pdf, failures, cancelled, active, overdue,
  round(100.0 * pdf / nullif(pdf + failures, 0), 1) as success_pct,
  timed, round(latency[1]::numeric, 1) as median_s, round(latency[2]::numeric, 1) as p95_s,
  (select string_agg(outcome || '=' || n, ', ' order by n desc, outcome)
     from reasons r where r.label = t.label) as failure_counts
from totals t order by duration;
