-- A contact's occupation (a key from the app's list, e.g. 'teacher') drives reminders on that job's day.
alter table public.contacts add column occupation text check (occupation ~ '^[a-z_]{2,40}$');

-- Reminders about a relation/occupation day carry the occasion key, so two days on the same date
-- for one contact stay separate jobs.
alter table public.scheduled_jobs add column occasion_key text check (occasion_key ~ '^[a-z0-9_]{2,40}$');
alter table public.scheduled_jobs drop constraint scheduled_jobs_idempotency;
alter table public.scheduled_jobs add constraint scheduled_jobs_idempotency
  unique nulls not distinct (source_type, source_id, channel, occurrence_date, event_id, occasion_key);

-- Unsent jobs follow the contact's current relation, gender and occupation; the planner re-creates the right ones.
create trigger contacts_purge_jobs_on_audience after update of relation, gender, occupation on public.contacts
  for each row when (old.relation is distinct from new.relation or old.gender is distinct from new.gender
                     or old.occupation is distinct from new.occupation)
  execute function public.purge_unsent_jobs();
