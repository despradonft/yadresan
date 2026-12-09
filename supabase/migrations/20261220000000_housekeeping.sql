-- Keeps the free tier's 500 MB database from filling up over the years.
-- Every reminder becomes a scheduled_jobs row; finished ones only matter for the outbox's recent history.
create or replace function public.prune_old_jobs(p_keep interval default interval '60 days')
returns integer language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.scheduled_jobs
    where status in ('sent', 'failed', 'skipped', 'cancelled')
      and coalesce(sent_at, run_at) < now() - p_keep
    returning 1
  )
  select count(*)::int from gone;
$$;
revoke execute on function public.prune_old_jobs(interval) from public, anon, authenticated;

-- Daily at 03:30 UTC: old finished reminders, and pg_cron's own run log (the scheduler runs every minute, 1440 rows a day).
select cron.schedule('prune-old-jobs', '30 3 * * *', $cron$ select public.prune_old_jobs() $cron$);
select cron.schedule('prune-cron-log', '40 3 * * *', $cron$ delete from cron.job_run_details where end_time < now() - interval '7 days' $cron$);
