// Turns contacts + rules into concrete jobs (pure; the scheduler Edge Function persists them).
import type { BirthDate } from '../calendar/birth-date.ts';
import { addDays, toISODate } from '../calendar/gregorian.ts';
import { jalaliToGregorian } from '../calendar/jalali.ts';
import { ageAt, nextBirthday } from '../birthday/next-occurrence.ts';
import { localDate, zonedTimeToUtc } from '../time/zoned.ts';
import { fitsAudience, occasionsAhead } from '../occasions/iran.ts';
import type { Relation } from '../templates/render.ts';

/** Days ahead of a one-off date (an expiry) for its early warning. */
export const EARLY_DAYS = 30;

export type Channel = 'email' | 'sms' | 'telegram' | 'whatsapp_link' | 'whatsapp_api' | 'web_push' | 'rubika' | 'forward';

export type PlanContact = {
  id: string; birth: BirthDate; is_archived: boolean;
  /** Drive relation/occupation days (mother's day, teacher's day...); optional for birthday-only planning. */
  relation?: Relation; occupation?: string | null; gender?: string | null;
};
/** Extra date of a contact (anniversary, custom). */
/** contact_id null: one of the user's own dates; once: remind for that single date, not every year. */
export type PlanEvent = { id: string; contact_id: string | null; date: BirthDate; once?: boolean };
export type PlanReminderRule = {
  id: string;
  contact_id: string | null;
  offset_days: number;
  remind_time: string;
  channels: Channel[];
  enabled: boolean;
};
export type PlannedJob = {
  source_type: 'reminder';
  source_id: string;
  /** null for the user's own dates */
  contact_id: string | null;
  channel: Channel;
  occurrence_date: string; // ISO Gregorian date of the birthday
  run_at: Date;
  status: 'pending';
  age: number | null;
  days_before: number;
  /** Set for reminders about a contact event; null for the birthday. */
  event_id: string | null;
  /** Set for reminders about a relation/occupation day (Occasion.key); null otherwise. */
  occasion_key: string | null;
};

export type PlanInput = {
  now: Date;
  timezone: string;
  contacts: PlanContact[];
  rules: PlanReminderRule[];
  events?: PlanEvent[];
  /** Plan jobs whose run_at falls in [now - graceMinutes, now + horizonHours]. */
  horizonHours?: number;
  graceMinutes?: number;
};

/**
 * Contact-specific reminder rules replace the user's defaults for that contact;
 * contacts without their own rules use the defaults (contact_id = null).
 */
export function planJobs(input: PlanInput): PlannedJob[] {
  const { now, timezone } = input;
  const horizonEnd = now.getTime() + (input.horizonHours ?? 48) * 3_600_000;
  const graceStart = now.getTime() - (input.graceMinutes ?? 60) * 60_000;
  // Start a day early so a job due just after local midnight of a passed birthday is not lost.
  const fromLocal = addDays(localDate(new Date(graceStart), timezone), -1);

  const defaults = input.rules.filter((r) => r.enabled && r.contact_id === null);
  const byContact = new Map<string, PlanReminderRule[]>();
  for (const r of input.rules) {
    if (r.contact_id === null) continue;
    const list = byContact.get(r.contact_id) ?? [];
    list.push(r);
    byContact.set(r.contact_id, list);
  }

  const jobs: PlannedJob[] = [];
  // Relation/occupation days in reach of any rule offset, computed once for all contacts.
  const maxOffset = Math.max(0, ...input.rules.map((r) => r.offset_days));
  const tagged = occasionsAhead(fromLocal, maxOffset + Math.ceil((horizonEnd - graceStart) / 86_400_000) + 2).filter((x) => x.occasion.for);
  const inWindow = (t: Date) => t.getTime() >= graceStart && t.getTime() <= horizonEnd;

  // Two occurrences cover reminders up to 60 days ahead across the year boundary.
  const twoAhead = (d: BirthDate) => {
    const first = nextBirthday(d, fromLocal);
    return [first, nextBirthday(d, addDays(first.date, 1))];
  };
  // A one-off date (an expiry) happens once: its own day, if still ahead.
  const occurrencesOf = (e: PlanEvent) => {
    if (!e.once || e.date.year == null) return twoAhead(e.date);
    const ymd = { y: e.date.year, m: e.date.month, d: e.date.day };
    const date = e.date.calendar === 'jalali' ? jalaliToGregorian(ymd) : ymd;
    return toISODate(date) >= toISODate(fromLocal) ? [{ date, age: null }] : [];
  };
  const remindersFor = (contact_id: string | null, rules: PlanReminderRule[]) =>
    (occ: { date: typeof fromLocal; age: number | null }, event_id: string | null, occasion_key: string | null = null) => {
      for (const r of rules) {
        const run_at = zonedTimeToUtc(addDays(occ.date, -r.offset_days), r.remind_time, timezone);
        if (!inWindow(run_at)) continue;
        for (const channel of r.channels) {
          jobs.push({
            source_type: 'reminder', source_id: r.id, contact_id, channel, occurrence_date: toISODate(occ.date),
            run_at, status: 'pending', age: occ.age, days_before: r.offset_days, event_id, occasion_key,
          });
        }
      }
    };

  // The user's own dates: no contact, so the default rules.
  const personal = remindersFor(null, defaults);
  // A one-off date (a card's expiry) also warns a month ahead: renewing takes time, a day's notice is too late.
  // source_id is the event, so it never collides with a default rule's job for the same date and channel.
  // shortcut: fixed 30 days on the first default rule's time; make it a per-date setting if users ask.
  const early = defaults.length > 0 && defaults.every((r) => r.offset_days < EARLY_DAYS)
    ? { ...defaults[0], offset_days: EARLY_DAYS, channels: [...new Set(defaults.flatMap((r) => r.channels))] }
    : null;
  for (const e of input.events ?? []) {
    if (e.contact_id !== null) continue;
    for (const occ of occurrencesOf(e)) {
      personal(occ, e.id);
      if (e.once && early) remindersFor(null, [{ ...early, id: e.id }])(occ, e.id);
    }
  }

  for (const c of input.contacts) {
    if (c.is_archived) continue;
    const own = byContact.get(c.id);
    const reminders = remindersFor(c.id, (own ?? defaults).filter((r) => r.enabled));
    for (const e of input.events ?? []) if (e.contact_id === c.id) for (const occ of occurrencesOf(e)) reminders(occ, e.id);

    for (const occ of twoAhead(c.birth)) reminders(occ, null);

    if (c.relation) {
      for (const { date, occasion } of tagged) {
        const age = ageAt(c.birth, date);
        if (fitsAudience(occasion, { relation: c.relation, occupation: c.occupation, gender: c.gender, age })) reminders({ date, age }, null, occasion.key);
      }
    }
  }
  return jobs;
}
