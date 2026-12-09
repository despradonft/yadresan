// Called every minute by pg_cron. Steps: plan -> skip stale -> dispatch.
// Everything goes to the user: reminders, and on the last days a suggested greeting + card they send themselves.
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  cardTitle, gregorianToJalali, localDate, OCCASIONS, pickTemplate, planJobs, toneFor, reminderText, renderTemplate, smsParts, toPersianDigits,
  type BirthDate, type Locale, type Relation, type TemplateRow, type Tone,
} from '../_shared/core/index.ts';
import { renderCardPng } from '../_shared/card.ts';
import { brevoProvider } from '../_shared/providers/email-brevo.ts';
import { resendProvider } from '../_shared/providers/email-resend.ts';
import { smsProviders } from '../_shared/providers/sms.ts';
import type { OutboundMessage, SendResult } from '../_shared/providers/types.ts';
import { pushToUser } from '../_shared/providers/web-push.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const APP_URL = env('APP_URL').replace(/\/$/, '');

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Profile = { id: string; locale: Locale; timezone: string; display_name: string | null; phone: string | null; app_alarms_at: string | null; app_alarms_until: string | null; app_seen_at: string | null };
const PROFILE_COLS = 'id, locale, timezone, display_name, phone, app_alarms_at, app_alarms_until, app_seen_at';
/** The phone checks in every ~12h from the background (mobile-shell/runners/heartbeat.js) and on every open. Silent longer than
 *  this (uninstalled, force-stopped, data cleared), its alarms may be gone, so reminders go by email. Android may delay a run. */
const APP_SEEN_FRESH_MS = 36 * 3600 * 1000;
type Contact = {
  id: string; full_name: string; nickname: string | null; relation: Relation; preferred_tone: Tone | null;
  birth_calendar: 'jalali' | 'gregorian'; birth_year: number | null; birth_month: number; birth_day: number;
  phone: string | null; email: string | null; telegram_chat_id: number | null; gift_ideas: string | null; is_archived: boolean;
  occupation: string | null; gender: string | null;
};
type Job = {
  id: string; user_id: string; source_type: 'reminder'; source_id: string; contact_id: string | null;
  channel: string; run_at: string; status: string; payload: Record<string, any>; attempts: number; max_attempts: number;
  occurrence_date: string; event_id: string | null; occasion_key: string | null;
};


Deno.serve(async (req) => {
  if (!env('CRON_SECRET') || req.headers.get('x-cron-secret') !== env('CRON_SECRET')) {
    return new Response('unauthorized', { status: 401 });
  }
  const now = new Date();
  profileCache.clear(); // isolates are reused between ticks
  const url = new URL(req.url);
  const report: Record<string, unknown> = {};
  try {
    // Planning is the heavy step; every 5 minutes is enough because it looks 48h ahead.
    if (now.getUTCMinutes() % 5 === 0 || url.searchParams.has('plan')) report.planned = await planAll(now);
    report.stale = await skipStale(now);
    report.dispatched = await dispatch();
    report.walls = await wallsOpened(now);
    return Response.json(report);
  } catch (e) {
    console.error(e);
    return Response.json({ ...report, error: (e as Error).message }, { status: 500 });
  }
});

// -----------------------------------------------------------------------------
// 1. Planner
// -----------------------------------------------------------------------------
async function planAll(now: Date): Promise<number> {
  let total = 0;
  const { data: systemTemplates } = await admin.from('message_templates').select('id, locale, tone, relation, body, user_id').is('user_id', null).eq('is_active', true);

  // shortcut: one user at a time (4 queries each); batch by user pages when there are >10k users.
  for (let from = 0; ; from += 500) {
    const { data: profiles, error } = await admin.from('profiles')
      .select(PROFILE_COLS).order('id').range(from, from + 499);
    if (error) throw error;
    if (!profiles?.length) break;
    for (const p of profiles as Profile[]) {
      try {
        total += await planUser(p, now, (systemTemplates ?? []) as TemplateRow[]);
      } catch (e) {
        console.error(`plan ${p.id}:`, e);
      }
    }
    if (profiles.length < 500) break;
  }
  return total;
}

async function planUser(p: Profile, now: Date, systemTemplates: TemplateRow[]): Promise<number> {
  const [contacts, rules, ownTemplates, events] = await Promise.all([
    admin.from('contacts').select('*').eq('user_id', p.id).eq('is_archived', false),
    admin.from('reminder_rules').select('id, contact_id, offset_days, remind_time, channels, enabled').eq('user_id', p.id).eq('enabled', true),
    admin.from('message_templates').select('id, locale, tone, relation, body, user_id').eq('user_id', p.id).eq('is_active', true),
    admin.from('contact_events').select('id, contact_id, kind, title, calendar, year, month, day, once').eq('user_id', p.id),
  ]);
  for (const r of [contacts, rules, ownTemplates, events]) if (r.error) throw r.error;
  if (!contacts.data?.length && !events.data?.length) return 0; // own dates need no contacts

  const contactById = new Map((contacts.data as Contact[]).map((c) => [c.id, c]));
  const templates = [...(ownTemplates.data ?? []), ...systemTemplates] as TemplateRow[];
  const eventById = new Map((events.data ?? []).map((e: any) => [e.id, e]));

  const planned = planJobs({
    now,
    timezone: p.timezone,
    contacts: (contacts.data as Contact[]).map((c) => ({
      id: c.id, is_archived: c.is_archived, relation: c.relation, occupation: c.occupation, gender: c.gender,
      birth: { calendar: c.birth_calendar, year: c.birth_year, month: c.birth_month, day: c.birth_day } satisfies BirthDate,
    })),
    rules: rules.data ?? [],
    events: (events.data ?? []).map((e: any) => ({
      id: e.id, contact_id: e.contact_id, once: e.once,
      date: { calendar: e.calendar, year: e.year, month: e.month, day: e.day } satisfies BirthDate,
    })),
  });
  if (!planned.length) return 0;

  const rows = planned.map((j) => {
    const ev = j.event_id ? eventById.get(j.event_id) : null;
    if (!j.contact_id) {
      // one of the user's own dates: no contact, no greeting to suggest
      const t = reminderText(p.locale, { name: '', daysBefore: j.days_before, age: j.age, event: { kind: ev.kind, title: ev.title, personal: true } });
      return {
        user_id: p.id, source_type: j.source_type, source_id: j.source_id, contact_id: null, channel: j.channel,
        occurrence_date: j.occurrence_date, run_at: j.run_at.toISOString(), status: j.status,
        payload: { kind: 'reminder', ...t, url: `${APP_URL}/calendar#dates` }, event_id: j.event_id, occasion_key: j.occasion_key,
      };
    }
    const c = contactById.get(j.contact_id)!;
    const oc = j.occasion_key ? OCCASIONS.find((o) => o.key === j.occasion_key) ?? null : null;
    const t = reminderText(p.locale, {
      name: c.nickname || c.full_name, daysBefore: j.days_before, age: j.age,
      giftIdeas: ev || oc ? null : c.gift_ideas, event: ev ? { kind: ev.kind, title: ev.title } : null, occasion: oc,
    });
    // On the last day or two before a birthday the reminder carries a ready greeting and card for the user to send.
    const suggest = !ev && !oc && j.days_before <= 1;
    const payload = {
      kind: 'reminder', ...t, contact_name: c.full_name,
      // emails show these in their own section (the push text keeps them in the body)
      ...(!ev && !oc && c.gift_ideas?.trim() && { gift_ideas: c.gift_ideas.trim().slice(0, 300) }),
      url: suggest ? `${APP_URL}/cards?contact=${c.id}` : `${APP_URL}/contacts/${c.id}`,
      // a few days ahead there is still time for friends to write: offer a wish wall
      ...(!ev && !oc && j.days_before >= 2 && { wall_url: `${APP_URL}/walls?contact=${c.id}` }),
      ...(suggest && { suggestion: birthdayText(p, c, templates, j.age), tone: toneFor(c.relation, c.preferred_tone), age: j.age }),
    };
    return {
      user_id: p.id, source_type: j.source_type, source_id: j.source_id, contact_id: j.contact_id, channel: j.channel,
      occurrence_date: j.occurrence_date, run_at: j.run_at.toISOString(), status: j.status, payload, event_id: j.event_id,
      occasion_key: j.occasion_key,
    };
  });

  const { error, count } = await admin.from('scheduled_jobs')
    .upsert(rows, { onConflict: 'source_type,source_id,channel,occurrence_date,contact_id,event_id,occasion_key', ignoreDuplicates: true, count: 'exact' });
  if (error) throw error;
  return count ?? 0;
}

/** Suggested greeting the user can copy: a template matching the contact's tone and relation. */
function birthdayText(p: Profile, c: Contact, templates: TemplateRow[], age: number | null): string {
  const tone = toneFor(c.relation, c.preferred_tone);
  const body = pickTemplate(templates, { locale: p.locale, tone, relation: c.relation, hasAge: age != null })?.body
    ?? (p.locale === 'fa' ? '{name} عزیز، تولدت مبارک! 🎉' : 'Happy birthday, {name}! 🎉');
  return renderTemplate(body, { name: c.full_name, nickname: c.nickname, age, sender: p.display_name }, p.locale);
}

/**
 * After an outage, due jobs pile up; "birthday is tomorrow" sent two days late is worse than nothing.
 * Retries (next_attempt_at) are at most ~30 minutes after run_at, so they are never caught here.
 */
async function skipStale(now: Date): Promise<number> {
  const { error, count } = await admin.from('scheduled_jobs')
    .update({ status: 'skipped', last_error: 'missed: scheduler was not running at run_at' }, { count: 'exact' })
    .in('status', ['pending', 'approved']).lt('run_at', new Date(now.getTime() - 6 * 3600_000).toISOString());
  if (error) throw error;
  return count ?? 0;
}

// -----------------------------------------------------------------------------
// 2. Dispatcher
// -----------------------------------------------------------------------------
async function dispatch(): Promise<{ sent: number; failed: number; retry: number }> {
  const stats = { sent: 0, failed: 0, retry: 0 };
  for (let round = 0; round < 5; round++) {
    const { data: jobs, error } = await admin.rpc('claim_due_jobs', { p_limit: 50 });
    if (error) throw error;
    if (!jobs?.length) break;
    await Promise.all((jobs as Job[]).map(async (job) => {
      let result: SendResult;
      try {
        result = await deliver(job);
      } catch (e) {
        result = { ok: false, error: (e as Error).message, retryable: true };
      }
      if (result.ok) {
        stats.sent++;
        await admin.from('scheduled_jobs').update({
          status: 'sent', sent_at: new Date().toISOString(), provider_message_id: result.id ?? null, locked_at: null, last_error: null,
        }).eq('id', job.id);
      } else if (result.retryable && job.attempts < job.max_attempts) {
        stats.retry++;
        const delayMin = 2 ** job.attempts; // 2, 4, 8, 16 minutes
        await admin.from('scheduled_jobs').update({
          status: 'pending', locked_at: null, last_error: result.error.slice(0, 1000),
          next_attempt_at: new Date(Date.now() + delayMin * 60_000).toISOString(),
        }).eq('id', job.id);
      } else if (result.error === SHOWN_BY_PHONE || result.error === ALREADY_EMAILED) {
        // No browser subscription and deliver() chose not to email it: the phone app shows this reminder from its
        // own local alarm (src/components/pwa/phone-reminders.tsx), or the same rule already emails it. Not a failure.
        await admin.from('scheduled_jobs').update({ status: 'skipped', locked_at: null, last_error: result.error }).eq('id', job.id);
      } else {
        stats.failed++;
        await admin.from('scheduled_jobs').update({ status: 'failed', locked_at: null, last_error: result.error.slice(0, 1000) }).eq('id', job.id);
      }
    }));
    if (jobs.length < 50) break;
  }
  return stats;
}

async function deliver(job: Job): Promise<SendResult> {
  const profile = await getProfile(job.user_id);
  const p = job.payload;
  const fa = profile.locale === 'fa';
  if (job.channel === 'sms') {
    // SMS stays short (each part costs credit): the text and card wait behind the link.
    const text = p.suggestion ? `${p.title}\n${fa ? 'متن و کارت تبریک آماده:' : 'Greeting text and card:'} ${p.url}` : `${p.title}\n${p.body}`;
    return sendSmsToUser(job.user_id, profile, text);
  }
  const body = p.suggestion
    ? `${p.body}\n\n${fa ? '✍️ متن پیشنهادی برای تبریک:' : '✍️ Suggested greeting:'}\n${p.suggestion}\n\n${fa ? '👆 متن و کارت را کپی کنید و خودتان بفرستید.' : '👆 Copy the text and card and send them yourself.'}`
    : p.body;
  // localhost links are useless outside the dev machine, so a dev setup sends the plain reminder.
  const buttons = p.wall_url && !APP_URL.includes('://localhost')
    ? [{ text: fa ? 'ساختن دیوار آرزو' : 'Start a wish wall', url: p.wall_url }, { text: fa ? 'باز کردن در یادرسان' : 'Open in Yadresan', url: p.url }]
    : undefined;
  const note = { title: p.title, body, url: p.url, buttons };
  // emails show the greeting in its own box, so their body is the reminder alone
  const mailOf = async () => ({ ...note, body: p.gift_ideas ? '' : p.suggestion ? p.body : body, gifts: p.gift_ideas, quote: p.suggestion ?? undefined, hero: emailHero(job, profile), image: p.suggestion ? await cardFor(job, profile) : undefined });
  if (job.channel !== 'web_push') {
    return sendToUser(job.user_id, profile, job.channel, await mailOf());
  }
  const pushed = await sendToUser(job.user_id, profile, 'web_push', note);
  if (pushed.ok || pushed.error !== 'web_push: no subscriptions') return pushed;
  const skip = await whyNotEmail(job, profile);
  if (skip) return { ok: false, error: skip, retryable: false };
  // Nowhere to show a notification: email it so the reminder still arrives.
  return sendToUser(job.user_id, profile, 'email', await mailOf());
}

/** The coloured header of a reminder email: who or what, when, and a picture for birthdays and occasions. */
export function emailHero(job: Pick<Job, 'payload' | 'occurrence_date' | 'contact_id' | 'event_id' | 'occasion_key'>, profile: Pick<Profile, 'locale' | 'timezone'>, now = new Date()): OutboundMessage['hero'] {
  const p = job.payload, fa = profile.locale !== 'en';
  const n = (x: number) => (fa ? toPersianDigits(x) : String(x));
  const today = localDate(now, profile.timezone);
  const days = Math.round((Date.parse(job.occurrence_date) - Date.UTC(today.y, today.m - 1, today.d)) / 864e5);
  const when = days <= 0 ? (fa ? 'امروز' : 'Today') : days === 1 ? (fa ? 'فردا' : 'Tomorrow') : fa ? `${n(days)} روز دیگر` : `In ${days} days`;
  const date = new Intl.DateTimeFormat(fa ? 'fa-IR-u-ca-persian' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${job.occurrence_date}T12:00:00Z`));
  const meta = [when, date].join(' · ');
  if (job.contact_id && !job.event_id && !job.occasion_key && p.contact_name) {
    const age = typeof p.age === 'number' && p.age > 0 ? (fa ? ` · ${n(p.age)} ساله می‌شود` : ` · turns ${p.age}`) : '';
    return { kicker: fa ? 'یادآوری تولد' : 'Birthday reminder', name: p.contact_name, meta: meta + age, art: 'cake' };
  }
  // the title starts with the occasion's emoji; the header has a picture instead
  const name = String(p.title ?? '').replace(/^[^\p{L}\p{N}]+/u, '');
  return { kicker: fa ? 'یادآوری' : 'Reminder', name, meta, art: job.occasion_key ? 'gift' : job.contact_id ? 'balloon' : undefined };
}

/** Skip codes, shown in plain words in the outbox (jobs page). */
const SHOWN_BY_PHONE = 'phone_app', ALREADY_EMAILED = 'email_rule';

/** A notification with no browser to go to is emailed, unless the phone app shows it or the same rule already emails it. */
async function whyNotEmail(job: Job, profile: Profile): Promise<string | null> {
  if (await phoneHasIt(job, profile)) return SHOWN_BY_PHONE;
  const { count } = await admin.from('scheduled_jobs').select('id', { count: 'exact', head: true })
    .eq('source_type', job.source_type).eq('source_id', job.source_id).eq('occurrence_date', job.occurrence_date).eq('channel', 'email')
    .filter('contact_id', job.contact_id ? 'eq' : 'is', job.contact_id ?? null).filter('event_id', job.event_id ? 'eq' : 'is', job.event_id ?? null)
    .filter('occasion_key', job.occasion_key ? 'eq' : 'is', job.occasion_key ?? null);
  return count ? ALREADY_EMAILED : null;
}

/**
 * Whether the phone app holds this reminder: the phone checked in lately (so its alarms are still there), the reminder falls
 * before its last alarm, and nothing it depends on (rule, contact, event) was added or edited since its last sync.
 */
async function phoneHasIt(job: Job, profile: Profile): Promise<boolean> {
  const since = profile.app_alarms_at;
  if (!since || !profile.app_seen_at || Date.now() - Date.parse(profile.app_seen_at) >= APP_SEEN_FRESH_MS) return false;
  if (!profile.app_alarms_until || Date.parse(job.run_at) > Date.parse(profile.app_alarms_until)) return false;
  const changed = (table: string, id: string) =>
    admin.from(table).select('id', { count: 'exact', head: true }).eq('id', id).or(`created_at.gt.${since},updated_at.gt.${since}`);
  const checks = [changed('reminder_rules', job.source_id)];
  if (job.contact_id) checks.push(changed('contacts', job.contact_id));
  if (job.event_id) checks.push(changed('contact_events', job.event_id));
  const results = await Promise.all(checks);
  return results.every((r) => !r.error && !r.count);
}

/** Jalali month of a YYYY-MM-DD date: picks the birth-month card. */
const jalaliMonth = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return gregorianToJalali({ y, m, d }).m; };

/** Renders the greeting card for the email; a failed render never blocks the text. No copy is kept (it is attached, and storage is capped). */
async function cardFor(job: Job, profile: Profile): Promise<Uint8Array | undefined> {
  const p = job.payload;
  try {
    const image = await renderCardPng(admin, {
      cardTemplateId: null, tone: p.tone ?? 'friendly', month: jalaliMonth(job.occurrence_date), title: cardTitle(profile.locale, p.tone ?? 'friendly'), name: p.contact_name, message: p.suggestion,
      age: p.age == null ? '' : profile.locale === 'fa' ? toPersianDigits(p.age) : String(p.age), rtl: profile.locale === 'fa',
    });
    return image;
  } catch (e) {
    console.error(`card ${job.id}:`, e);
    return undefined;
  }
}

/**
 * SMS to the user through the app's SMS account, paid from their credit. Credit is taken first and
 * refunded on failure. Running out is told to the user on their other channels right away.
 */
async function sendSmsToUser(userId: string, profile: Profile, text: string): Promise<SendResult> {
  if (!profile.phone) return { ok: false, error: 'no phone number on the account', retryable: false };
  if (!env('PLATFORM_SMS_API_KEY')) return { ok: false, error: 'sms is not set up on the server', retryable: false };
  const units = smsParts(text);
  const { data: ok, error } = await admin.rpc('consume_sms_credit', { p_user: userId, p_units: units });
  if (error) return { ok: false, error: error.message, retryable: true };
  if (!ok) {
    const fa = profile.locale === 'fa';
    await notifyUser(userId, profile, {
      title: fa ? '⚠️ اعتبار پیامک کافی نیست' : '⚠️ Not enough SMS credit',
      body: fa ? 'یادآوری پیامکی ارسال نشد. اعتبار پیامک را در تنظیمات شارژ کنید.' : 'An SMS reminder was not sent. Top up your SMS credit in Settings.',
      url: `${APP_URL}/settings#sms`,
    });
    return { ok: false, error: `insufficient SMS credit (${units} needed)`, retryable: false };
  }
  const provider = smsProviders[env('PLATFORM_SMS_PROVIDER') || 'kavenegar'];
  const r = provider
    ? await provider.send({ to: profile.phone, text }, { secret: env('PLATFORM_SMS_API_KEY'), config: { sender: env('PLATFORM_SMS_SENDER') || undefined } })
    : { ok: false as const, error: 'unknown PLATFORM_SMS_PROVIDER', retryable: false };
  if (!r.ok) await admin.rpc('refund_sms_credit', { p_user: userId, p_units: units });
  return r;
}

// -----------------------------------------------------------------------------
// 4. Wish walls: tell the owner the moment a wall opens
// -----------------------------------------------------------------------------
type OpenedWall = { id: string; user_id: string; honoree: string; for_me: boolean; reveal_token: string; reveal_at: string; created_at: string };

async function wallsOpened(now: Date): Promise<number> {
  // the update is the claim: a tick that overlaps this one gets nothing back for the same wall
  const { data, error } = await admin.from('wish_walls').update({ opened_sent: true })
    .eq('opened_sent', false).lte('reveal_at', now.toISOString())
    .gt('reveal_at', new Date(now.getTime() - 2 * 86_400_000).toISOString()) // older ones would be news from the past
    .select('id, user_id, honoree, for_me, reveal_token, reveal_at, created_at');
  if (error) throw error;
  let sent = 0;
  for (const w of (data ?? []) as OpenedWall[]) {
    if (Date.parse(w.reveal_at) - Date.parse(w.created_at) < 120_000) continue; // opened on creation: the owner is looking at it
    const { count } = await admin.from('wish_entries').select('id', { count: 'exact', head: true }).eq('wall_id', w.id).eq('approved', true);
    if (!count) continue; // an empty wall is not worth a buzz
    const p = await getProfile(w.user_id);
    const fa = p.locale === 'fa';
    const n = fa ? toPersianDigits(String(count)) : String(count);
    const url = w.for_me ? `${APP_URL}/r/${w.reveal_token}` : `${APP_URL}/walls/${w.id}`;
    const note: UserNote = w.for_me
      ? { title: fa ? '💌 دیوارت باز شد!' : '💌 Your wall is open!', body: fa ? `${n} پیام منتظرته. بازش کن.` : `${n} messages are waiting for you.`, url }
      : { title: fa ? `💌 دیوار ${w.honoree} باز شد` : `💌 ${w.honoree}'s wall is open`, body: fa ? `${n} آرزو جمع شد. همین حالا لینک سورپرایز را برایش بفرست.` : `${n} wishes are in. Send them the surprise link now.`, url };
    // localhost links are useless outside the dev machine
    if (!APP_URL.includes('://localhost')) note.buttons = [{ text: fa ? (w.for_me ? 'باز کن' : 'مشاهده') : 'Open', url }];
    if ((await notifyUser(w.user_id, p, note)).ok) sent++;
  }
  return sent;
}

// -----------------------------------------------------------------------------
// Helpers: delivering to the user
// -----------------------------------------------------------------------------
type UserNote = { title: string; body: string; url?: string; buttons?: OutboundMessage['buttons']; image?: Uint8Array; quote?: string; gifts?: string; hero?: OutboundMessage['hero'] };

async function sendToUser(userId: string, profile: Profile, channel: string, n: UserNote): Promise<SendResult> {
  switch (channel) {
    case 'web_push':
      return pushToUser(admin, userId, {
        title: n.title, body: n.body, url: n.url,
        actions: n.buttons?.filter((b) => b.url).slice(0, 2).map((b, i) => ({ action: `a${i}`, title: b.text, url: b.url! })),
      });
    case 'email': {
      if (!env('BREVO_API_KEY') && !env('RESEND_API_KEY')) return { ok: false, error: 'BREVO_API_KEY / RESEND_API_KEY not set', retryable: false };
      const email = (await admin.auth.admin.getUserById(userId)).data.user?.email;
      if (!email) return { ok: false, error: 'user has no email', retryable: false };
      const fa = profile.locale === 'fa';
      // the card day links to the card studio, so the button says what happens there
      const open = n.quote ? (fa ? 'ویرایش و ارسال کارت' : 'Edit and send the card') : fa ? 'باز کردن در یادرسان' : 'Open in Yadresan';
      const buttons = n.buttons ?? (n.url ? [{ text: open, url: n.url }] : undefined);
      const msg: OutboundMessage = { to: email, subject: n.title, text: n.body, buttons, image: n.image, quote: n.quote, gifts: n.gifts, hero: n.hero, lang: profile.locale === 'en' ? 'en' : 'fa', appUrl: APP_URL.includes('://localhost') ? undefined : APP_URL };
      const config = { from: env('EMAIL_FROM') };
      // Brevo first (300 free a day), Resend when Brevo is missing or refuses (daily cap reached, outage).
      const first = env('BREVO_API_KEY') ? await brevoProvider.send(msg, { secret: env('BREVO_API_KEY'), config }) : null;
      if (first?.ok || !env('RESEND_API_KEY')) return first!;
      if (first) console.error(`email via brevo failed, trying resend: ${first.error}`);
      return resendProvider.send(msg, { secret: env('RESEND_API_KEY'), config });
    }
    default:
      return { ok: false, error: `unsupported user channel ${channel}`, retryable: false };
  }
}

/** Push and email; succeeds if either delivers. */
async function notifyUser(userId: string, profile: Profile, n: UserNote): Promise<SendResult> {
  const errors: string[] = [];
  let anyOk = false;
  for (const ch of ['web_push', 'email']) {
    const r = await sendToUser(userId, profile, ch, n);
    if (r.ok) anyOk = true;
    else errors.push(r.error);
  }
  return anyOk ? { ok: true } : { ok: false, error: errors.join(' | '), retryable: false };
}

const profileCache = new Map<string, Profile>();
async function getProfile(id: string): Promise<Profile> {
  const hit = profileCache.get(id);
  if (hit) return hit;
  const { data, error } = await admin.from('profiles').select(PROFILE_COLS).eq('id', id).single();
  if (error) throw error;
  profileCache.set(id, data as Profile);
  return data as Profile;
}
