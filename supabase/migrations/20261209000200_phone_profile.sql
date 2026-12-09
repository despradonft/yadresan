-- Phone sign-in (SMS one-time code through the Send SMS auth hook) and profile personalization.
-- The profile is created from the phone number; the user then picks a name, avatar and accent color.
alter table public.profiles
  add column phone text unique,
  add column avatar_path text check (avatar_path is null or char_length(avatar_path) <= 300),
  add column accent text not null default 'anar' check (accent in ('anar', 'firuzeh', 'lajvard', 'zafaran', 'pesteh', 'bademjan'));

-- phone is copied from auth.users and is never set by the user directly.
grant update (avatar_path, accent) on public.profiles to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, locale, phone)
  values (
    new.id,
    nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 100), ''),
    case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'fa' end::public.app_locale,
    nullif(new.phone, '')
  );

  insert into public.reminder_rules (user_id, contact_id, offset_days, remind_time, channels) values
    (new.id, null, 7, '09:00', '{web_push,email}'),
    (new.id, null, 1, '09:00', '{web_push}'),
    (new.id, null, 0, '08:00', '{web_push}');
  return new;
end $$;

-- Keeps profiles.phone in step when the user changes their number in Auth.
create or replace function public.sync_profile_phone()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set phone = nullif(new.phone, '') where id = new.id;
  return new;
end $$;

create trigger on_auth_user_phone_changed after update of phone on auth.users
  for each row when (old.phone is distinct from new.phone) execute function public.sync_profile_phone();
