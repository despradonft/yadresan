-- A one-off personal date (an expiry) gets a 30-day early warning whose source_id is the event, not a rule
-- (see planJobs in src/core/scheduling/plan.ts). Its time and channels come from the default rules, so any
-- change to a default rule drops the unsent early warnings; the scheduler plans them again on its next tick.
create or replace function public.purge_early_warnings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- only the defaults (contact_id null) feed early warnings; WHEN cannot read NEW and OLD on a multi-event trigger
  if coalesce(new.contact_id, old.contact_id) is not null then return null; end if;
  delete from public.scheduled_jobs
   where user_id = coalesce(new.user_id, old.user_id)
     and contact_id is null
     and event_id is not null
     and source_id = event_id
     and (status in ('pending', 'awaiting_approval', 'approved') or (status = 'skipped' and run_at > now()));
  return null;
end $$;

revoke all on function public.purge_early_warnings() from public, anon, authenticated;

create trigger reminder_rules_purge_early_warnings after insert or update or delete on public.reminder_rules
  for each row execute function public.purge_early_warnings();
