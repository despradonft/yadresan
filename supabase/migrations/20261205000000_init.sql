-- =============================================================================
-- Birthday Reminder & Auto-Greeting — initial schema (Phase 1)
-- Target: Supabase (PostgreSQL 15+)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Extensions
-- -----------------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pg_net with schema extensions;   -- HTTP calls from pg_cron to Edge Functions (Phase 2)
create extension if not exists pg_cron;                          -- schedule itself is created in Phase 2
create extension if not exists supabase_vault with schema vault; -- encrypted storage for user API keys

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.calendar_type as enum ('jalali', 'gregorian');
create type public.app_locale    as enum ('fa', 'en');
create type public.theme_pref    as enum ('system', 'light', 'dark');
create type public.gender_type   as enum ('male', 'female', 'other', 'unspecified');
create type public.relation_type as enum
  ('close_friend', 'friend', 'family', 'partner', 'colleague', 'acquaintance', 'other');
create type public.message_tone  as enum ('friendly', 'formal', 'funny', 'romantic');
create type public.channel_type  as enum
  ('email', 'sms', 'telegram', 'whatsapp_link', 'whatsapp_api', 'web_push');
create type public.job_source    as enum ('reminder', 'birthday_message');
create type public.job_status    as enum
  ('pending',            -- planned, waiting for run_at
   'awaiting_approval',  -- birthday message waiting for the user's OK
   'approved',           -- user approved, waiting for run_at
   'processing',         -- claimed by the dispatcher
   'sent',
   'failed',             -- gave up after max_attempts
   'cancelled',          -- cancelled by the user
   'skipped');           -- not sent on purpose (approval expired, missing address, ...)

-- -----------------------------------------------------------------------------
-- Helper functions
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Validates a birth date in its native calendar. Year is optional (age unknown).
-- shortcut: Jalali Esfand 30 is accepted for any year here because the 33-year
-- leap rule lives in src/core (Phase 2); the app layer rejects it for non-leap years.
create or replace function public.is_valid_birth_date(
  cal public.calendar_type, y smallint, m smallint, d smallint
) returns boolean language sql immutable set search_path = '' as $$
  select m between 1 and 12
     and d >= 1
     and case cal
       when 'jalali' then
         d <= case when m <= 6 then 31 else 30 end
         and (y is null or y between 1278 and 1500)
       when 'gregorian' then
         d <= case
                when m = 2 then
                  case when y is null or (y % 4 = 0 and (y % 100 <> 0 or y % 400 = 0))
                       then 29 else 28 end
                when m in (4, 6, 9, 11) then 30
                else 31
              end
         and (y is null or y between 1900 and 2100)
     end
$$;

-- =============================================================================
-- Tables
-- =============================================================================

-- -----------------------------------------------------------------------------
-- profiles: one row per auth user, created by trigger
-- -----------------------------------------------------------------------------
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  display_name       text check (char_length(display_name) <= 100),
  locale             public.app_locale    not null default 'fa',
  default_calendar   public.calendar_type not null default 'jalali',
  timezone           text                 not null default 'Asia/Tehran',
  theme              public.theme_pref    not null default 'system',
  default_send_time  time                 not null default '00:00',
  -- personal Telegram bot link (set by the telegram-webhook function, never by the client)
  telegram_chat_id   bigint unique,
  telegram_link_code text unique,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create or replace function public.validate_profile()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'invalid timezone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end $$;

create trigger profiles_validate before insert or update of timezone on public.profiles
  for each row execute function public.validate_profile();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- contacts
-- -----------------------------------------------------------------------------
create table public.contacts (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  full_name         text not null check (char_length(btrim(full_name)) between 1 and 120),
  nickname          text check (char_length(nickname) <= 60),
  gender            public.gender_type   not null default 'unspecified',
  relation          public.relation_type not null default 'friend',
  birth_calendar    public.calendar_type not null,
  birth_year        smallint,
  birth_month       smallint not null,
  birth_day         smallint not null,
  phone             text check (phone ~ '^\+?[0-9]{6,15}$'),          -- normalized digits, E.164-like
  email             text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  telegram_username text check (telegram_username ~ '^[A-Za-z0-9_]{5,32}$'),
  telegram_chat_id  bigint,
  avatar_path       text check (char_length(avatar_path) <= 512),    -- object path in the 'avatars' bucket
  gift_ideas        text check (char_length(gift_ideas) <= 4000),
  notes             text check (char_length(notes) <= 4000),
  preferred_tone    public.message_tone,
  is_archived       boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint contacts_birth_valid
    check (public.is_valid_birth_date(birth_calendar, birth_year, birth_month, birth_day)),
  -- target for composite FKs: children can only point at a contact of the same user
  constraint contacts_id_user_key unique (id, user_id)
);

create index contacts_birthday_idx on public.contacts (user_id, birth_calendar, birth_month, birth_day)
  where not is_archived;
create index contacts_name_trgm_idx on public.contacts using gin (full_name extensions.gin_trgm_ops);

create trigger contacts_updated_at before update on public.contacts
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- reminder_rules: reminders for the USER. contact_id NULL = default for all contacts.
-- -----------------------------------------------------------------------------
create table public.reminder_rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id  uuid,
  offset_days smallint not null check (offset_days between 0 and 60),
  remind_time time not null default '09:00',
  channels    public.channel_type[] not null default '{web_push}'
              check (cardinality(channels) > 0
                     and channels <@ array['email', 'telegram', 'web_push']::public.channel_type[]),
  enabled     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (contact_id, user_id) references public.contacts (id, user_id) on delete cascade,
  constraint reminder_rules_unique unique nulls not distinct (user_id, contact_id, offset_days, remind_time)
);

create index reminder_rules_contact_idx on public.reminder_rules (contact_id);

create trigger reminder_rules_updated_at before update on public.reminder_rules
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- message_templates: user_id NULL = system template (seeded)
-- placeholders: {name} {nickname} {age} {sender}
-- -----------------------------------------------------------------------------
create table public.message_templates (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid default auth.uid() references auth.users (id) on delete cascade,
  locale     public.app_locale    not null,
  tone       public.message_tone  not null,
  relation   public.relation_type,                 -- NULL = fits any relation
  title      text check (char_length(title) <= 80),
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  requires_age boolean generated always as (body like '%{age}%') stored, -- skip when birth_year is unknown
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index message_templates_lookup_idx on public.message_templates (locale, tone, relation) where is_active;
create index message_templates_user_idx on public.message_templates (user_id);

create trigger message_templates_updated_at before update on public.message_templates
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- card_templates: graphics for the dynamic card generator. user_id NULL = system.
-- layout example: {"text":[{"bind":"name","x":540,"y":620,"size":72,"color":"#fff","font":"Vazirmatn","weight":700}]}
-- -----------------------------------------------------------------------------
create table public.card_templates (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 80),
  background_path text not null check (char_length(background_path) <= 512), -- 'card-templates' bucket
  width           integer not null default 1080 check (width between 200 and 4096),
  height          integer not null default 1080 check (height between 200 and 4096),
  layout          jsonb not null default '{}' check (jsonb_typeof(layout) = 'object'),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index card_templates_user_idx on public.card_templates (user_id);

create trigger card_templates_updated_at before update on public.card_templates
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- auto_messages: greeting sent TO the birthday person, one row per contact+channel.
-- template_id NULL and custom_body NULL = pick a system template by tone/relation at send time.
-- -----------------------------------------------------------------------------
create table public.auto_messages (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id       uuid not null,
  channel          public.channel_type not null check (channel <> 'web_push'), -- web push only reaches the user
  enabled          boolean not null default true,
  send_time        time not null default '00:00',      -- local time in profiles.timezone
  template_id      uuid references public.message_templates (id) on delete set null,
  custom_body      text check (char_length(btrim(custom_body)) between 1 and 2000),
  card_template_id uuid references public.card_templates (id) on delete set null,
  attach_card      boolean not null default false,
  require_approval boolean not null default false,
  approval_lead    interval not null default '1 hour'
                   check (approval_lead between interval '5 minutes' and interval '24 hours'),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (contact_id, user_id) references public.contacts (id, user_id) on delete cascade,
  constraint auto_messages_contact_channel_key unique (contact_id, channel)
);

create index auto_messages_user_idx on public.auto_messages (user_id);

-- A user may only reference their own or system templates.
create or replace function public.check_auto_message_refs()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.template_id is not null and not exists (
       select 1 from public.message_templates t
        where t.id = new.template_id and (t.user_id is null or t.user_id = new.user_id)) then
    raise exception 'message template not accessible' using errcode = '42501';
  end if;
  if new.card_template_id is not null and not exists (
       select 1 from public.card_templates c
        where c.id = new.card_template_id and (c.user_id is null or c.user_id = new.user_id)) then
    raise exception 'card template not accessible' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger auto_messages_check_refs before insert or update of template_id, card_template_id
  on public.auto_messages for each row execute function public.check_auto_message_refs();
create trigger auto_messages_updated_at before update on public.auto_messages
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- channel_connections: user's own provider credentials (Resend key, SMS key, bot token...).
-- The secret itself lives in Vault; only its id is stored here.
-- -----------------------------------------------------------------------------
create table public.channel_connections (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  channel          public.channel_type not null check (channel not in ('whatsapp_link', 'web_push')),
  label            text not null default 'default' check (char_length(btrim(label)) between 1 and 40),
  config           jsonb not null default '{}' check (jsonb_typeof(config) = 'object'), -- non-secret: provider, sender, from
  secret_id        uuid,                                  -- vault.secrets.id, set only via set_channel_secret()
  is_verified      boolean not null default false,
  last_verified_at timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint channel_connections_unique unique (user_id, channel, label)
);

create trigger channel_connections_updated_at before update on public.channel_connections
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- push_subscriptions: Web Push endpoints of the user's browsers / installed PWA
-- -----------------------------------------------------------------------------
create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint     text not null check (endpoint ~ '^https://' and char_length(endpoint) <= 1024),
  p256dh       text not null check (char_length(p256dh) <= 256),
  auth         text not null check (char_length(auth) <= 256),
  user_agent   text check (char_length(user_agent) <= 512),
  last_used_at timestamptz,
  created_at   timestamptz not null default now(),
  constraint push_subscriptions_unique unique (user_id, endpoint)
);

-- -----------------------------------------------------------------------------
-- scheduled_jobs: outbox for reminders and birthday messages.
-- Written by the planner (service_role); the user can only approve or cancel.
-- -----------------------------------------------------------------------------
create table public.scheduled_jobs (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  source_type         public.job_source  not null,
  source_id           uuid not null,               -- reminder_rules.id or auto_messages.id
  contact_id          uuid not null,
  channel             public.channel_type not null,
  occurrence_date     date not null,               -- Gregorian date of the birthday being handled
  run_at              timestamptz not null,
  status              public.job_status not null default 'pending',
  payload             jsonb not null default '{}' check (jsonb_typeof(payload) = 'object'), -- rendered text, card path, recipient
  approval_token_hash text,                         -- sha256 of the one-click approve token
  approval_expires_at timestamptz,
  approved_at         timestamptz,
  attempts            smallint not null default 0,
  max_attempts        smallint not null default 5,
  next_attempt_at     timestamptz,
  locked_at           timestamptz,
  last_error          text,
  sent_at             timestamptz,
  provider_message_id text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  foreign key (contact_id, user_id) references public.contacts (id, user_id) on delete cascade,
  constraint scheduled_jobs_idempotency unique (source_type, source_id, channel, occurrence_date)
);

create index scheduled_jobs_due_idx on public.scheduled_jobs (coalesce(next_attempt_at, run_at))
  where status in ('pending', 'approved');
create index scheduled_jobs_approval_idx on public.scheduled_jobs (run_at)
  where status = 'awaiting_approval';
create index scheduled_jobs_user_idx on public.scheduled_jobs (user_id, run_at desc);
create index scheduled_jobs_contact_idx on public.scheduled_jobs (contact_id);
create index scheduled_jobs_source_idx on public.scheduled_jobs (source_id);

create trigger scheduled_jobs_updated_at before update on public.scheduled_jobs
  for each row execute function public.set_updated_at();

-- The client may only cancel a not-yet-sent job or approve one awaiting approval.
create or replace function public.guard_job_status_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if not (
         (old.status in ('pending', 'awaiting_approval', 'approved') and new.status = 'cancelled')
      or (old.status = 'awaiting_approval' and new.status = 'approved' and old.run_at > now())
    ) then
      raise exception 'illegal status transition % -> %', old.status, new.status using errcode = '42501';
    end if;
    if new.status = 'approved' then
      new.approved_at := now();
    end if;
  end if;
  return new;
end $$;

create trigger scheduled_jobs_guard_status before update of status on public.scheduled_jobs
  for each row execute function public.guard_job_status_change();

-- When a rule, auto-message or contact birthday changes, drop its unsent jobs;
-- the planner rebuilds them on its next tick. User-cancelled jobs are kept; future skipped jobs
-- (e.g. missing phone) are dropped so adding the recipient takes effect.
create or replace function public.purge_unsent_jobs()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'contacts' then
    delete from public.scheduled_jobs
     where contact_id = old.id
       and (status in ('pending', 'awaiting_approval', 'approved') or (status = 'skipped' and run_at > now()));
  else
    delete from public.scheduled_jobs
     where source_id = old.id
       and (status in ('pending', 'awaiting_approval', 'approved') or (status = 'skipped' and run_at > now()));
  end if;
  return null;
end $$;

create trigger reminder_rules_purge_jobs after update or delete on public.reminder_rules
  for each row execute function public.purge_unsent_jobs();
create trigger auto_messages_purge_jobs after update or delete on public.auto_messages
  for each row execute function public.purge_unsent_jobs();
create trigger contacts_purge_jobs
  after update of full_name, nickname, birth_calendar, birth_year, birth_month, birth_day,
                  phone, email, telegram_chat_id, is_archived
  on public.contacts for each row execute function public.purge_unsent_jobs();

-- =============================================================================
-- New user bootstrap: profile + default reminders (7 days, 1 day, birthday morning)
-- =============================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, locale)
  values (
    new.id,
    nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 100), ''),
    case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'fa' end::public.app_locale
  );

  insert into public.reminder_rules (user_id, contact_id, offset_days, remind_time, channels) values
    (new.id, null, 7, '09:00', '{web_push,email}'),
    (new.id, null, 1, '09:00', '{web_push}'),
    (new.id, null, 0, '08:00', '{web_push}');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================================
-- Vault helpers for channel secrets
-- =============================================================================

-- Client calls this to store/rotate a credential. It never returns the secret.
create or replace function public.set_channel_secret(p_connection_id uuid, p_secret text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_secret_id uuid;
begin
  if p_secret is null or char_length(p_secret) = 0 or char_length(p_secret) > 4096 then
    raise exception 'invalid secret' using errcode = '22023';
  end if;

  select c.secret_id into v_secret_id
    from public.channel_connections c
   where c.id = p_connection_id and c.user_id = auth.uid()
   for update;
  if not found then
    raise exception 'connection not found' using errcode = '42501';
  end if;

  if v_secret_id is null then
    v_secret_id := vault.create_secret(p_secret, 'channel_connection:' || p_connection_id::text,
                                       'user channel credential');
  else
    perform vault.update_secret(v_secret_id, p_secret);
  end if;

  update public.channel_connections
     set secret_id = v_secret_id, is_verified = false, last_verified_at = null
   where id = p_connection_id;
end $$;

-- Server-only: Edge Functions (service_role) read the decrypted secret to send.
create or replace function public.get_channel_secret(p_connection_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select ds.decrypted_secret
    from public.channel_connections c
    join vault.decrypted_secrets ds on ds.id = c.secret_id
   where c.id = p_connection_id
$$;

create or replace function public.delete_channel_secret()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.secret_id is not null then
    delete from vault.secrets where id = old.secret_id;
  end if;
  return null;
end $$;

create trigger channel_connections_delete_secret after delete on public.channel_connections
  for each row execute function public.delete_channel_secret();

-- =============================================================================
-- Privileges
-- Supabase grants everything to anon/authenticated by default; tighten it.
-- =============================================================================
revoke all on public.profiles, public.contacts, public.reminder_rules, public.message_templates,
              public.card_templates, public.auto_messages, public.channel_connections,
              public.push_subscriptions, public.scheduled_jobs
  from anon;

-- profiles: created by trigger, deleted by cascade; client edits preferences only
revoke insert, update, delete on public.profiles from authenticated;
grant update (display_name, locale, default_calendar, timezone, theme, default_send_time)
  on public.profiles to authenticated;

-- channel_connections: secret_id / verification are server-managed
revoke insert, update on public.channel_connections from authenticated;
grant insert (channel, label, config) on public.channel_connections to authenticated;
grant update (label, config) on public.channel_connections to authenticated;

-- scheduled_jobs: read + status change (approve/cancel) only
revoke insert, update, delete on public.scheduled_jobs from authenticated;
grant update (status) on public.scheduled_jobs to authenticated;

-- functions: trigger functions are not callable as RPC; secrets reader is server-only
revoke execute on function
  public.set_updated_at(), public.validate_profile(), public.check_auto_message_refs(),
  public.guard_job_status_change(), public.purge_unsent_jobs(), public.handle_new_user(),
  public.delete_channel_secret(), public.get_channel_secret(uuid), public.set_channel_secret(uuid, text)
  from public, anon, authenticated;
grant execute on function public.set_channel_secret(uuid, text) to authenticated;
grant execute on function public.get_channel_secret(uuid) to service_role;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles            enable row level security;
alter table public.contacts            enable row level security;
alter table public.reminder_rules      enable row level security;
alter table public.message_templates   enable row level security;
alter table public.card_templates      enable row level security;
alter table public.auto_messages       enable row level security;
alter table public.channel_connections enable row level security;
alter table public.push_subscriptions  enable row level security;
alter table public.scheduled_jobs      enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "contacts: owner" on public.contacts
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "reminder_rules: owner" on public.reminder_rules
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "auto_messages: owner" on public.auto_messages
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "channel_connections: owner" on public.channel_connections
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "push_subscriptions: owner" on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- templates: system rows readable by everyone signed in, writes only on own rows
create policy "message_templates: read own or system" on public.message_templates
  for select to authenticated using (user_id is null or user_id = (select auth.uid()));
create policy "message_templates: insert own" on public.message_templates
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "message_templates: update own" on public.message_templates
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "message_templates: delete own" on public.message_templates
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "card_templates: read own or system" on public.card_templates
  for select to authenticated using (user_id is null or user_id = (select auth.uid()));
create policy "card_templates: insert own" on public.card_templates
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "card_templates: update own" on public.card_templates
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "card_templates: delete own" on public.card_templates
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "scheduled_jobs: read own" on public.scheduled_jobs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "scheduled_jobs: update own" on public.scheduled_jobs
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- =============================================================================
-- Storage
--   avatars/{uid}/...          private, user uploads contact photos
--   cards/{uid}/...            private, generated greeting cards (written by service_role)
--   card-templates/system/...  public backgrounds; card-templates/{uid}/... user uploads
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars',        'avatars',        false, 5242880,  array['image/jpeg', 'image/png', 'image/webp']),
  ('cards',          'cards',          false, 10485760, array['image/png', 'image/jpeg', 'image/webp']),
  ('card-templates', 'card-templates', true,  10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "avatars: owner read" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "cards: owner read" on storage.objects
  for select to authenticated
  using (bucket_id = 'cards' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "card-templates: owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'card-templates' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "card-templates: owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'card-templates' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'card-templates' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "card-templates: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'card-templates' and (storage.foldername(name))[1] = (select auth.uid())::text);
