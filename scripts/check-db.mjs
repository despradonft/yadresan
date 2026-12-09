// Applies the migrations + seed to PGlite with Supabase stubs, then runs the RLS assertions.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { readFileSync } from 'node:fs';

const root = process.argv[2];
const db = new PGlite({ extensions: { pgcrypto, pg_trgm } });

await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema extensions; create schema auth; create schema storage; create schema vault; create schema cron; create schema net;
grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;
-- what Supabase does by default: API roles get everything in public, RLS/revokes narrow it
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema storage to anon, authenticated, service_role;
create table auth.users (id uuid primary key, instance_id uuid, aud text, role text, email text, phone text,
  raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true),
         (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated, service_role;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text, description text);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(s text, n text, d text) returns uuid language sql as $$ insert into vault.secrets(secret, name, description) values (s, n, d) returning id $$;
create function vault.update_secret(i uuid, s text) returns void language sql as $$ update vault.secrets set secret = s where id = i $$;
create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ select 1::bigint $$;
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ select 1::bigint $$;
`);

const strip = (sql) => sql.replace(/^create extension if not exists (pg_net|pg_cron|supabase_vault).*$/gm, '');
for (const f of ['20261205000000_init.sql', '20261205000100_scheduler.sql', '20261206000000_contact_events.sql', '20261207000000_purge_fixes.sql', '20261208000000_iran_channel_values.sql', '20261208000100_iran_market.sql', '20261209000000_greetings.sql', '20261209000100_cards.sql', '20261209000200_phone_profile.sql', '20261209000300_contact_purpose.sql', '20261210000000_platform_accounts.sql', '20261210000100_reminders_only.sql', '20261210000200_cards_v2.sql', '20261211000000_relation_values.sql', '20261211000100_occupation_days.sql', '20261212000000_cards_lalezar.sql', '20261213000000_cards_type.sql', '20261214000000_wish_walls.sql', '20261215000000_personal_dates.sql', '20261216000000_greetings_more.sql', '20261217000000_early_warning_purge.sql', '20261218000000_no_bots.sql', '20261219000000_app_alarms.sql', '20261220000000_housekeeping.sql', '20261221000000_api_grants.sql']) {
  await db.exec(strip(readFileSync(`${root}/supabase/migrations/${f}`, 'utf8')));
  console.log('applied', f);
}
// supabase grants table privileges to API roles by default; the migration then revokes. Re-run the
// grant before the revokes would be ideal; here grant first then replay the privilege section.
await db.exec(readFileSync(`${root}/supabase/seed.sql`, 'utf8'));
console.log('seeded');

let pass = 0, fail = 0;
const ok = (cond, msg) => { cond ? pass++ : fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); };
async function throwsCode(sql, code, msg) {
  try { await db.exec(sql); ok(false, `${msg} (no error)`); }
  catch (e) { ok(e.code === code, `${msg} [${e.code} ${e.message.slice(0, 80)}]`); }
}
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222', C = '33333333-3333-3333-3333-333333333333';
const as = (u) => `set role authenticated; select set_config('request.jwt.claims', '{"sub":"${u}","role":"authenticated"}', false);`;

await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
  ('${A}', 'a@t.local', '{"display_name":"Ali"}'), ('${B}', 'b@t.local', '{"locale":"en"}');`);
ok((await db.query(`select count(*)::int n from profiles`)).rows[0].n === 2, 'profiles auto-created');
ok((await db.query(`select locale from profiles where id='${B}'`)).rows[0].locale === 'en', 'locale from metadata');
ok((await db.query(`select count(*)::int n from reminder_rules where user_id='${A}'`)).rows[0].n === 3, '3 default rules');
const P = '44444444-4444-4444-4444-444444444444';
await db.exec(`insert into auth.users (id, phone) values ('${P}', '989121234567')`);
ok((await db.query(`select phone, display_name from profiles where id='${P}'`)).rows[0].phone === '989121234567', 'profile created from phone');
await db.exec(`update auth.users set phone = '989351112233' where id = '${P}'`);
ok((await db.query(`select phone from profiles where id='${P}'`)).rows[0].phone === '989351112233', 'phone change synced');
ok((await db.query(`select bool_or(requires_age) a, bool_and(requires_age) b from message_templates`)).rows[0].a === true, 'requires_age generated');
{
  const r = (await db.query(`select count(*) filter (where is_active)::int a, count(*) filter (where is_active and background_path like '%.png' and width = 1080 and height = 1350)::int v2 from card_templates where user_id is null`)).rows[0];
  ok(r.a === 29 && r.v2 === 29, 'only the 29 current system cards are active');
}
{
  const r = (await db.query(`select count(*)::int n from card_templates c, jsonb_array_elements(c.layout->'text') b where c.user_id is null and c.is_active and b->>'bind' = 'name' and b->>'font' = 'Lalezar'`)).rows[0];
  ok(r.n === 29, 'every system card names the person in Lalezar');
}

await db.exec(as(A));
await db.exec(`insert into contacts (id, full_name, birth_calendar, birth_month, birth_day) values ('${C}', 'Sara', 'jalali', 12, 30)`);
ok(true, 'A adds contact');
await throwsCode(`insert into contacts (full_name, birth_calendar, birth_month, birth_day) values ('x','jalali',7,31)`, '23514', 'Mehr 31 rejected');
await db.exec(`insert into contacts (full_name, relation, occupation, birth_calendar, birth_month, birth_day) values ('Maman', 'mother', 'teacher', 'jalali', 3, 3)`);
ok((await db.query(`select count(*)::int n from contacts where relation = 'mother' and occupation = 'teacher'`)).rows[0].n === 1, 'precise relation and occupation saved');
await throwsCode(`insert into contacts (full_name, occupation, birth_calendar, birth_month, birth_day) values ('x', 'Bad Job!', 'jalali', 1, 1)`, '23514', 'malformed occupation rejected');
await throwsCode(`insert into contacts (full_name, birth_calendar, birth_year, birth_month, birth_day) values ('x','gregorian',2001,2,29)`, '23514', 'Feb 29 non-leap rejected');
await db.exec(`insert into reminder_rules (contact_id, offset_days, remind_time, channels) values ('${C}', 0, '09:00', '{sms}')`);
ok(true, 'A can be reminded by SMS');
await db.exec(`delete from reminder_rules where contact_id = '${C}'`);
ok((await db.query(`select count(*)::int n from message_templates where user_id is null`)).rows[0].n > 0, 'A reads system templates');
await throwsCode(`update profiles set telegram_chat_id = 42 where id = '${A}'`, '42501', 'cannot set telegram_chat_id');
await throwsCode(`update profiles set phone = '989120000000' where id = '${A}'`, '42501', 'cannot set own phone');
await throwsCode(`update profiles set app_alarms_until = now() + interval '1 year' where id = '${A}'`, '42501', 'cannot set phone-alarm marker (it decides email fallback)');
await throwsCode(`update profiles set phone_token_hash = 'x', app_seen_at = now() where id = '${A}'`, '42501', 'cannot forge the phone check-in');
await db.exec(`update profiles set accent = 'firuzeh', avatar_path = '${A}/me.png' where id = '${A}'`);
ok(true, 'A personalizes profile');
await throwsCode(`update profiles set accent = 'neon' where id = '${A}'`, '23514', 'unknown accent rejected');
await db.exec(`update profiles set timezone = 'Europe/Berlin', theme = 'dark' where id = '${A}'`);
ok(true, 'A updates own preferences');
await throwsCode(`update profiles set timezone = 'Mars/Base' where id = '${A}'`, '22023', 'invalid timezone rejected');
await throwsCode(`select claim_due_jobs(10)`, '42501', 'A cannot claim jobs');
await throwsCode(`insert into reminder_rules (offset_days, remind_time, channels) values (2, '09:00', '{telegram}')`, '23514', 'bot channels are gone (telegram)');
await throwsCode(`insert into reminder_rules (offset_days, remind_time, channels) values (2, '09:00', '{web_push,rubika}')`, '23514', 'bot channels are gone (rubika)');

await db.exec(as(B));
ok((await db.query(`select * from contacts`)).rows.length === 0, 'B cannot see A contacts');
ok((await db.query(`update contacts set full_name='hacked' where id='${C}' returning 1`)).rows.length === 0, 'B cannot update A contact');
await throwsCode(`insert into reminder_rules (contact_id, offset_days) values ('${C}', 3)`, '23503', 'B cannot attach rule to A contact');
await throwsCode(`insert into scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at)
  values ('${B}','reminder',gen_random_uuid(),'${C}','email',current_date,now())`, '42501', 'clients cannot insert jobs');

// ---- service role: scheduler flow ----
await db.exec(`reset role; set role service_role;`);
await db.exec(`insert into scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at, status)
  values ('${A}','reminder',gen_random_uuid(),'${C}','email','2027-03-20', now() + interval '1 hour','pending'),
         ('${A}','reminder',gen_random_uuid(),'${C}','web_push','2027-03-20', now() - interval '1 minute','pending')`);
const claimed = (await db.query(`select * from claim_due_jobs(10)`)).rows;
ok(claimed.length === 1 && claimed[0].status === 'processing' && claimed[0].attempts === 1, 'claim_due_jobs claims only due pending job');
ok((await db.query(`select * from claim_due_jobs(10)`)).rows.length === 0, 'claimed job not claimed twice');

await db.exec(`reset role; set role anon;`);
await throwsCode(`select id from scheduled_jobs`, '42501', 'anon cannot read jobs');
await db.exec(`reset role;`);
const jobId = (await db.query(`select id from scheduled_jobs where channel='email' and occurrence_date='2027-03-20'`)).rows[0].id;

// ---- user status transitions ----
await db.exec(as(A));
await throwsCode(`update scheduled_jobs set status = 'sent' where id = '${jobId}'`, '42501', 'user cannot mark job sent');
await db.exec(`update scheduled_jobs set status = 'cancelled' where id = '${jobId}'`);
ok((await db.query(`select status from scheduled_jobs where id='${jobId}'`)).rows[0].status === 'cancelled', 'user cancels a pending reminder');
await db.exec(`reset role;`);

// ---- contact events ----
await db.exec(as(A));
const ev = (await db.query(`insert into contact_events (contact_id, kind, calendar, month, day) values ('${C}', 'anniversary', 'jalali', 12, 30) returning id`)).rows[0].id;
await throwsCode(`insert into contact_events (contact_id, kind, calendar, month, day) values ('${C}', 'custom', 'jalali', 1, 1)`, '23514', 'custom event needs a title');
await throwsCode(`insert into contact_events (contact_id, kind, calendar, month, day) values ('${C}', 'anniversary', 'jalali', 8, 31)`, '23514', 'event date validated');
await db.exec(as(B));
ok((await db.query(`select count(*)::int n from contact_events`)).rows[0].n === 0, 'B cannot read A events');
await throwsCode(`insert into contact_events (contact_id, kind, calendar, month, day) values ('${C}', 'anniversary', 'jalali', 1, 1)`, '23503', 'B cannot add event to A contact');
await db.exec(`reset role;`);
const rule = (await db.query(`select id from reminder_rules where user_id='${A}' limit 1`)).rows[0].id;
await db.exec(`insert into scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at, event_id)
  values ('${A}','reminder','${rule}','${C}','web_push','2029-03-20', now() + interval '1 day', null),
         ('${A}','reminder','${rule}','${C}','web_push','2029-03-20', now() + interval '1 day', '${ev}')`);
ok((await db.query(`select count(*)::int n from scheduled_jobs where occurrence_date='2029-03-20'`)).rows[0].n === 2, 'birthday and event jobs on same date coexist');
{
  // Two people born the same day share the default rule: each needs their own reminder.
  const twin = (await db.query(`insert into contacts (user_id, full_name, birth_calendar, birth_month, birth_day) values ('${A}', 'Twin', 'jalali', 12, 30) returning id`)).rows[0].id;
  await db.exec(`insert into scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at)
    values ('${A}','reminder','${rule}','${twin}','web_push','2029-03-20', now() + interval '1 day')
    on conflict on constraint scheduled_jobs_idempotency do nothing`);
  ok((await db.query(`select count(*)::int n from scheduled_jobs where contact_id='${twin}'`)).rows[0].n === 1, 'same-day birthdays of two contacts each get a reminder');
  await db.exec(`delete from contacts where id='${twin}'`);
}
{
  // Housekeeping keeps the free 500 MB database small: old finished jobs go, recent or unsent ones stay.
  await db.exec(`insert into scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at, status, sent_at) values
    ('${A}','reminder','${rule}','${C}','email','2020-01-01', now() - interval '90 days', 'sent', now() - interval '90 days'),
    ('${A}','reminder','${rule}','${C}','email','2020-01-02', now() - interval '90 days', 'pending', null),
    ('${A}','reminder','${rule}','${C}','email','2020-01-03', now() - interval '5 days', 'sent', now() - interval '5 days')`);
  const pruned = (await db.query(`select public.prune_old_jobs() n`)).rows[0].n;
  const left = (await db.query(`select occurrence_date::text d from scheduled_jobs where occurrence_date < '2021-01-01' order by 1`)).rows.map((r) => r.d);
  ok(pruned === 1 && left.join() === '2020-01-02,2020-01-03', `old finished jobs pruned, recent and unsent kept [${pruned}: ${left}]`);
  await db.exec(`delete from scheduled_jobs where occurrence_date < '2021-01-01'`);
}
await throwsCode(`insert into scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at)
  values ('${A}','reminder','${rule}','${C}','web_push','2029-03-20', now())`, '23505', 'birthday job still idempotent (null event_id)');
await db.exec(as(A));
await db.exec(`update contact_events set day = 29 where id = '${ev}'`);
await db.exec(`reset role;`);
ok((await db.query(`select count(*)::int n from scheduled_jobs where event_id='${ev}'`)).rows[0].n === 0, 'editing event purges its pending jobs');
ok((await db.query(`select count(*)::int n from scheduled_jobs where occurrence_date='2029-03-20'`)).rows[0].n === 1, 'birthday job untouched by event edit');

// ---- personal dates (no contact) ----
await db.exec(as(A));
const pe = (await db.query(`insert into contact_events (kind, title, calendar, year, month, day, once) values ('expiry', 'کارت ملت', 'jalali', 1406, 5, 31, true) returning id`)).rows[0].id;
ok(!!pe, 'personal expiry date saved without a contact');
await db.exec(`insert into contact_events (kind, calendar, month, day) values ('first_meet', 'jalali', 2, 14)`);
await throwsCode(`insert into contact_events (kind, calendar, month, day) values ('memorial', 'jalali', 3, 3)`, '23514', 'personal memorial needs a title (whose)');
await throwsCode(`insert into contact_events (kind, title, calendar, month, day) values ('expiry', 'x', 'jalali', 5, 31)`, '23514', 'expiry must be one-off');
await throwsCode(`insert into contact_events (kind, title, calendar, month, day, once) values ('custom', 'x', 'jalali', 5, 1, true)`, '23514', 'one-off date needs a year');
await db.exec(as(B));
ok((await db.query(`select count(*)::int n from contact_events where contact_id is null`)).rows[0].n === 0, 'B cannot read A personal dates');
await db.exec(`reset role;`);
await db.exec(`insert into scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at, event_id)
  values ('${A}','reminder','${rule}',null,'web_push','2027-10-23', now() + interval '1 day', '${pe}')`);
ok((await db.query(`select count(*)::int n from scheduled_jobs where event_id='${pe}' and contact_id is null`)).rows[0].n === 1, 'job for a personal date has no contact');
// the 30-day early warning (source_id = the event) is replanned whenever a default rule changes
await db.exec(`insert into scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at, event_id)
  values ('${A}','reminder','${pe}',null,'email','2027-10-23', now() + interval '1 day', '${pe}')`);
const early = async () => (await db.query(`select count(*)::int n from scheduled_jobs where source_id='${pe}'`)).rows[0].n;
await db.exec(as(A));
await db.exec(`update reminder_rules set remind_time = '08:00' where id = '${rule}'`);
await db.exec(`reset role;`);
ok(await early() === 0, 'default rule change drops unsent early warnings');

// ---- purge on profile / contact rule / template change ----
const seedJob = (src, type = 'reminder') => db.exec(`insert into scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at)
  values ('${A}','${type}','${src}','${C}','web_push','2030-03-20', now() + interval '1 day') on conflict do nothing`);
await seedJob(rule);
await db.exec(as(A));
await db.exec(`update profiles set theme = 'dark'`);
await db.exec(`reset role;`);
ok((await db.query(`select count(*)::int n from scheduled_jobs where occurrence_date='2030-03-20'`)).rows[0].n === 1, 'unrelated profile change keeps jobs');
await db.exec(as(A));
await db.exec(`update profiles set timezone = 'Asia/Dubai'`);
await db.exec(`reset role;`);
ok((await db.query(`select count(*)::int n from scheduled_jobs where occurrence_date='2030-03-20'`)).rows[0].n === 0, 'timezone change purges unsent jobs');
await seedJob(rule);
await db.exec(as(A));
await db.exec(`insert into reminder_rules (contact_id, offset_days, remind_time) values ('${C}', 3, '10:00')`);
await db.exec(`reset role;`);
ok((await db.query(`select count(*)::int n from scheduled_jobs where occurrence_date='2030-03-20'`)).rows[0].n === 0, 'first contact rule purges default-rule jobs of that contact');
await db.exec(as(A));
const tpl = (await db.query(`insert into message_templates (locale, tone, body) values ('fa', 'friendly', 'x {name}') returning id`)).rows[0].id;
await db.exec(`reset role;`);
await db.exec(`insert into scheduled_jobs (user_id, source_type, source_id, contact_id, channel, occurrence_date, run_at, payload)
  values ('${A}','reminder','${rule}','${C}','email','2030-03-20', now() + interval '1 day', '{"suggestion":"x"}')`);
await db.exec(as(A));
await db.exec(`update message_templates set body = 'y {name}' where id = '${tpl}'`);
await db.exec(`reset role;`);
ok((await db.query(`select count(*)::int n from scheduled_jobs where occurrence_date='2030-03-20'`)).rows[0].n === 0, 'template edit purges reminders carrying a suggested greeting');

// ---- SMS credit & payments ----
await db.exec(as(A));
ok((await db.query(`select sms_credit from profiles where id='${A}'`)).rows[0].sms_credit === 10, 'new accounts start with 10 free SMS');
await throwsCode(`update profiles set sms_credit = 999`, '42501', 'user cannot set own SMS credit');
await throwsCode(`select complete_payment('A000000000000000000001', '1', 'x')`, '42501', 'user cannot complete a payment');
await throwsCode(`select consume_sms_credit('${A}', 1)`, '42501', 'user cannot touch credit functions');
await db.query(`select start_payment('sms_200', 'A000000000000000000001')`);
await throwsCode(`select start_payment('nope', 'A000000000000000000002')`, 'P0002', 'unknown package rejected');
ok((await db.query(`select amount_rial, sms_count from payments`)).rows[0].amount_rial === 1000000, 'payment amount comes from the package');
await throwsCode(`insert into payments (user_id, package_id, sms_count, amount_rial, authority) values ('${A}','sms_50',9999,1,'A000000000000000000003')`, '42501', 'user cannot insert payments');
await db.exec(as(B));
ok((await db.query(`select count(*)::int n from payments`)).rows[0].n === 0, 'B cannot see A payments');
await db.exec(`reset role;`);
ok((await db.query(`select complete_payment('A000000000000000000001', '777', '6037****1234') n`)).rows[0].n === 200, 'complete_payment adds credit');
ok((await db.query(`select complete_payment('A000000000000000000001', '777', '6037****1234') n`)).rows[0].n === 0, 'complete_payment is idempotent');
ok((await db.query(`select sms_credit from profiles where id='${A}'`)).rows[0].sms_credit === 210, 'credit is 10 free + 200 bought');
ok((await db.query(`select consume_sms_credit('${A}', 150) v`)).rows[0].v === true, 'consume within balance');
ok((await db.query(`select consume_sms_credit('${A}', 61) v`)).rows[0].v === false, 'consume beyond balance refused');
ok((await db.query(`select sms_credit from profiles where id='${A}'`)).rows[0].sms_credit === 60, 'balance never negative');

// ---- wish walls ----
{
  const W = '55555555-5555-4555-8555-555555555555';
  await db.exec(as(A));
  await db.exec(`insert into wish_walls (id, contact_id, honoree, reveal_at, share_token, reveal_token) values ('${W}', '${C}', 'Sara', now() + interval '1 day', 'share-token-aaaaaaaaaaaa', 'reveal-token-aaaaaaaaaaa')`);
  ok(true, 'A opens a wish wall');
  await db.exec(`insert into wish_walls (honoree, occasion, for_me, reveal_at, share_token, reveal_token) values ('Ali', 'farewell', true, now(), 'share-token-bbbbbbbbbbbb', 'reveal-token-bbbbbbbbbbb')`);
  ok(true, 'A opens a farewell wall for themselves');
  await throwsCode(`insert into wish_walls (honoree, occasion, reveal_at, share_token, reveal_token) values ('x', 'party', now(), 'share-token-cccccccccccc', 'reveal-token-ccccccccccc')`, '23514', 'unknown occasion rejected');
  await throwsCode(`insert into wish_entries (wall_id, author, message) values ('${W}', 'x', 'y')`, '42501', 'owner cannot forge a friend wish');
  await db.exec(`reset role;`);
  await db.exec(`insert into wish_entries (wall_id, author, message, sticker) values ('${W}', 'Reza', 'HBD', 'party-popper')`);
  await throwsCode(`insert into wish_entries (wall_id, author, message, sticker) values ('${W}', 'R', 'x', '../evil.svg')`, '23514', 'sticker must be a pack key');
  await db.exec(as(A));
  ok((await db.query(`update wish_entries set approved = false returning 1`)).rows.length === 1, 'owner hides a wish');
  await throwsCode(`update wish_entries set message = 'forged'`, '42501', 'owner cannot rewrite a friend wish');
  await throwsCode(`update wish_walls set thanks = 'fake'`, '42501', 'owner cannot write the birthday person reply');
  await throwsCode(`update wish_walls set opened_sent = false`, '42501', 'owner cannot re-arm the opening notice');
  await throwsCode(`update wish_walls set seen_at = now()`, '42501', 'owner cannot fake that the honoree opened the wall');
  await throwsCode(`update wish_entries set voice_path = 'x/y.webm'`, '42501', 'owner cannot swap a friend\'s voice');
  await throwsCode(`update wish_entries set key_hash = null`, '42501', 'owner cannot touch the writer\'s key');
  await throwsCode(`update wish_entries set reply = 'fake'`, '42501', 'owner cannot answer for the birthday person');
  await throwsCode(`update wish_entries set loved = true`, '42501', 'owner cannot heart for the birthday person');
  ok((await db.query(`update wish_walls set is_open = false where id = '${W}' returning 1`)).rows.length === 1, 'owner closes a wall');
  await db.exec(as(B));
  ok((await db.query(`select (select count(*) from wish_walls) + (select count(*) from wish_entries) n`)).rows[0].n == 0, 'B cannot see A walls or wishes');
  ok((await db.query(`delete from wish_entries returning 1`)).rows.length === 0, 'B cannot delete A wishes');
  await db.exec(`reset role; set role anon;`);
  await throwsCode(`select * from wish_walls`, '42501', 'anon cannot read walls');
  await throwsCode(`select * from wish_entries`, '42501', 'anon cannot read wishes');
  await db.exec(`reset role;`);
}

// ---- cascade ----
await db.exec(`delete from auth.users where id = '${A}'`);
ok((await db.query(`select (select count(*) from contacts) + (select count(*) from scheduled_jobs) + (select count(*) from wish_walls) + (select count(*) from wish_entries) + (select count(*) from reminder_rules where user_id='${A}') n`)).rows[0].n == 0, 'deleting user cascades');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
