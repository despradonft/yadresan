-- Extra dates per contact (wedding anniversary, custom occasions). Users get reminders for them
-- with the same rules as birthdays; no auto greeting (birthday templates would be wrong there).

create table public.contact_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id uuid not null,
  kind       text not null check (kind in ('anniversary', 'custom')),
  title      text check (char_length(btrim(title)) between 1 and 60),
  calendar   public.calendar_type not null,
  year       smallint,
  month      smallint not null,
  day        smallint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (contact_id, user_id) references public.contacts (id, user_id) on delete cascade,
  constraint contact_events_date_valid check (public.is_valid_birth_date(calendar, year, month, day)),
  constraint contact_events_custom_title check (kind <> 'custom' or title is not null)
);

create index contact_events_contact_idx on public.contact_events (contact_id);

create trigger contact_events_updated_at before update on public.contact_events
  for each row execute function public.set_updated_at();

alter table public.contact_events enable row level security;
create policy "contact_events: owner" on public.contact_events
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Jobs for an event carry its id; the rule id stays in source_id so rule changes still purge them.
alter table public.scheduled_jobs
  add column event_id uuid references public.contact_events (id) on delete cascade;
create index scheduled_jobs_event_idx on public.scheduled_jobs (event_id) where event_id is not null;
alter table public.scheduled_jobs drop constraint scheduled_jobs_idempotency;
alter table public.scheduled_jobs add constraint scheduled_jobs_idempotency
  unique nulls not distinct (source_type, source_id, channel, occurrence_date, event_id);

create or replace function public.purge_unsent_jobs()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'contacts' then
    delete from public.scheduled_jobs
     where contact_id = old.id
       and (status in ('pending', 'awaiting_approval', 'approved') or (status = 'skipped' and run_at > now()));
  elsif tg_table_name = 'contact_events' then
    delete from public.scheduled_jobs
     where event_id = old.id
       and (status in ('pending', 'awaiting_approval', 'approved') or (status = 'skipped' and run_at > now()));
  else
    delete from public.scheduled_jobs
     where source_id = old.id
       and (status in ('pending', 'awaiting_approval', 'approved') or (status = 'skipped' and run_at > now()));
  end if;
  return null;
end $$;

create trigger contact_events_purge_jobs after update on public.contact_events
  for each row execute function public.purge_unsent_jobs();
