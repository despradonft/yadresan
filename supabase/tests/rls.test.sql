-- pgTAP checks for schema rules and tenant isolation. Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- ---------- setup (as postgres) ----------
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data) values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'a@test.local', '{"display_name":"Ali","locale":"fa"}', '{}'),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'b@test.local', '{"locale":"en"}', '{}');

insert into public.message_templates (user_id, locale, tone, body)
values (null, 'fa', 'friendly', 'system template for test {name}');

select is((select count(*)::int from public.profiles
            where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')),
          2, 'profiles are created for new users');
select is((select locale::text from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
          'en', 'locale comes from signup metadata');
select is((select count(*)::int from public.reminder_rules
            where user_id = '11111111-1111-1111-1111-111111111111' and contact_id is null),
          3, 'three default reminder rules are created');

-- ---------- user A ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.contacts (id, full_name, birth_calendar, birth_month, birth_day)
    values ('33333333-3333-3333-3333-333333333333', 'Sara', 'jalali', 12, 30)$$,
  'A can add a contact (Esfand 30, no year)');
select throws_ok(
  $$insert into public.contacts (full_name, birth_calendar, birth_month, birth_day)
    values ('Bad', 'jalali', 7, 31)$$,
  '23514', null, 'Jalali Mehr 31 is rejected');
select throws_ok(
  $$insert into public.contacts (full_name, birth_calendar, birth_year, birth_month, birth_day)
    values ('Bad', 'gregorian', 2001, 2, 29)$$,
  '23514', null, 'Feb 29 in a non-leap year is rejected');
select lives_ok(
  $$insert into public.reminder_rules (contact_id, offset_days, channels)
    values ('33333333-3333-3333-3333-333333333333', 0, '{sms}')$$,
  'A can be reminded by SMS about own contact');
select is((select count(*)::int from public.message_templates where user_id is null) >= 1,
          true, 'A can read system templates');
select throws_ok(
  $$update public.profiles set telegram_chat_id = 42 where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'A cannot set server-managed profile columns');
select is((select sms_credit from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
          10, 'new accounts start with 10 free SMS');
select throws_ok(
  $$update public.profiles set sms_credit = 9999 where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'A cannot top up own SMS credit');

-- ---------- user B ----------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is_empty($$select 1 from public.contacts$$, 'B cannot see A''s contacts');
select is_empty($$select 1 from public.reminder_rules where user_id = '11111111-1111-1111-1111-111111111111'$$, 'B cannot see A''s reminder rules');
select is_empty(
  $$update public.contacts set full_name = 'hacked'
     where id = '33333333-3333-3333-3333-333333333333' returning 1$$,
  'B cannot update A''s contact');
select throws_ok(
  $$insert into public.reminder_rules (contact_id, offset_days)
    values ('33333333-3333-3333-3333-333333333333', 3)$$,
  '23503', null, 'B cannot attach a rule to A''s contact');
select throws_ok(
  $$insert into public.scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at)
    values ('22222222-2222-2222-2222-222222222222', 'reminder', gen_random_uuid(),
            '33333333-3333-3333-3333-333333333333', 'email', current_date, now())$$,
  '42501', null, 'clients cannot insert jobs');

reset role;
select is((select full_name from public.contacts where id = '33333333-3333-3333-3333-333333333333'),
          'Sara', 'A''s contact is unchanged');

select * from finish();
rollback;
