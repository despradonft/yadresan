-- When the Android app last scheduled this user's reminders as local alarms on the phone.
-- The scheduler uses it to decide what to do with a notification the user has no browser subscription for:
-- recent → the phone shows it itself (skip); otherwise → send it by email so the reminder is not lost.
-- Written only by the server (service role); clients cannot update it.
alter table public.profiles add column if not exists app_alarms_at timestamptz;
-- The last alarm the phone holds (at most 64, or 400 on Android, a year ahead): later reminders are not on the phone.
alter table public.profiles add column if not exists app_alarms_until timestamptz;
-- Last sign of life from the phone app: opening it, or the background check-in every ~12h (mobile-shell/runners/heartbeat.js).
alter table public.profiles add column if not exists app_seen_at timestamptz;
-- sha256 of the phone's check-in token (the token itself only lives on the phone). One phone per account.
alter table public.profiles add column if not exists phone_token_hash text;
create unique index if not exists profiles_phone_token_hash_idx on public.profiles (phone_token_hash) where phone_token_hash is not null;
revoke update (app_alarms_at, app_alarms_until, app_seen_at, phone_token_hash) on public.profiles from authenticated, anon;

-- Bug fix: the job key had no contact, so two contacts born the same day under the same (default) rule
-- collided and the second reminder was silently dropped by the planner's "ignore duplicates" upsert.
alter table public.scheduled_jobs drop constraint scheduled_jobs_idempotency;
alter table public.scheduled_jobs add constraint scheduled_jobs_idempotency
  unique nulls not distinct (source_type, source_id, channel, occurrence_date, contact_id, event_id, occasion_key);
