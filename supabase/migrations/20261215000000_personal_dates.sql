-- The user's own important dates, not tied to a contact: their wedding, the day they met someone, a death
-- anniversary, a bank card's expiry. They live in contact_events with contact_id null and use the default
-- reminder rules. "once" dates (an expiry) remind for that single date, not every year.

alter table public.contact_events alter column contact_id drop not null;

alter table public.contact_events drop constraint contact_events_kind_check;
alter table public.contact_events add constraint contact_events_kind_check
  check (kind in ('anniversary', 'first_meet', 'memorial', 'expiry', 'custom'));

alter table public.contact_events add column once boolean not null default false;
-- a one-off date needs its year; an expiry is always one-off
alter table public.contact_events add constraint contact_events_once_year check (not once or year is not null);
alter table public.contact_events add constraint contact_events_expiry_once check (kind <> 'expiry' or once);
-- without a contact the title says whose memorial, which card, what happened
alter table public.contact_events add constraint contact_events_personal_title
  check (contact_id is not null or kind in ('anniversary', 'first_meet') or title is not null);

create index contact_events_personal_idx on public.contact_events (user_id) where contact_id is null;

-- reminders about a personal date have no contact
alter table public.scheduled_jobs alter column contact_id drop not null;
