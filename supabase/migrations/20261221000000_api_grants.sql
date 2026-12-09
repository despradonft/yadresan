-- Supabase projects created from late 2026 no longer grant table access to the API roles by default.
-- The earlier migrations were written for the old default (everything granted, then narrowed by revokes),
-- so on a new project the server got "permission denied for table profiles". This restores the old
-- default and replays every table-level revoke/grant of the earlier migrations, in order.
-- On an older project the grants already exist and this changes nothing.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

-- 20261205000000_init.sql (auto_messages and channel_connections were dropped since)
revoke all on public.profiles, public.contacts, public.reminder_rules, public.message_templates, public.card_templates, public.push_subscriptions, public.scheduled_jobs from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant update (display_name, locale, default_calendar, timezone, theme, default_send_time) on public.profiles to authenticated;
revoke insert, update, delete on public.scheduled_jobs from authenticated;
grant update (status) on public.scheduled_jobs to authenticated;
-- 20261208000100_iran_market.sql
revoke all on public.sms_packages, public.payments from anon;
revoke insert, update, delete on public.sms_packages, public.payments from authenticated;
-- 20261209000200_phone_profile.sql
grant update (avatar_path, accent) on public.profiles to authenticated;
-- 20261214000000_wish_walls.sql
revoke all on public.wish_walls, public.wish_entries from anon;
revoke insert on public.wish_entries from authenticated;
revoke update on public.wish_entries from authenticated;
grant update (approved) on public.wish_entries to authenticated;
revoke update on public.wish_walls from authenticated;
grant update (reveal_at, require_approval, is_open, card_template_id, tune) on public.wish_walls to authenticated;
-- 20261219000000_app_alarms.sql
revoke update (app_alarms_at, app_alarms_until, app_seen_at, phone_token_hash) on public.profiles from authenticated, anon;
