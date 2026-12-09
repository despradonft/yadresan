import "server-only";
// The phone app's reminder list, shared by the web shell's server action and the native app's API route.
import { ANDROID_MAX, OCCASIONS, PHONE_HORIZON_DAYS, PHONE_MAX, phoneJobs, planJobs, reminderText } from "@/core/index.ts";
import { newPhoneToken, phoneTokenHash } from "@/lib/phone-token";
import { createAdminClient } from "@/lib/supabase/admin";
import { isDemo } from "@/lib/supabase/demo";
import type { Db } from "@/services/client";
import * as contacts from "@/services/contacts.service";
import * as settings from "@/services/settings.service";

export type PhoneNotice = { id: number; at: string; title: string; body: string; url: string };

/**
 * The next reminders for the phone app to schedule as local notifications: the same planner and wording as
 * the server's scheduler (supabase/functions/scheduler-tick), notification channel only, ~two months ahead.
 */
export async function phonePlan(supabase: Db, userId: string, platform: string = "ios"): Promise<{ notices: PhoneNotice[]; token: string | null }> {
  const android = platform === "android"; // untrusted input: anything else gets the small iOS budget
  const max = android ? ANDROID_MAX : PHONE_MAX;
  const now = new Date();
  const [profile, people, events, rules] = await Promise.all([
    settings.getProfile(supabase),
    contacts.listContacts(supabase),
    contacts.listEvents(supabase),
    (async () => (await supabase.from("reminder_rules").select("id, contact_id, offset_days, remind_time, channels, enabled")).data ?? [])(),
  ]);
  const byId = new Map(people.map((c) => [c.id, c]));
  const eventById = new Map(events.map((e) => [e.id, e]));
  const horizonHours = PHONE_HORIZON_DAYS[android ? "android" : "ios"] * 24;
  const jobs = phoneJobs(planJobs({
    now, timezone: profile.timezone, horizonHours, graceMinutes: 0,
    contacts: people.map((c) => ({ id: c.id, birth: contacts.toBirthDate(c), is_archived: c.is_archived, relation: c.relation, occupation: c.occupation, gender: c.gender })),
    rules: rules as Parameters<typeof planJobs>[0]["rules"],
    events: events.map((e) => ({ id: e.id, contact_id: e.contact_id, date: contacts.eventDate(e), once: e.once })),
  }), max);
  // Only called once the phone allows notifications. Tells the scheduler what this phone shows itself: everything planned
  // as of now, up to the last alarm (the phone holds `max`). Anything later, or edited after now, goes by email; when capped,
  // stop just before the last alarm time, since other reminders at that same minute may not have fit.
  const until = jobs.length >= max ? new Date(jobs[jobs.length - 1].run_at.getTime() - 1) : new Date(now.getTime() + horizonHours * 3600_000);
  let token: string | null = null;
  if (!isDemo) {
    // a fresh check-in token on every sync, for the background runner (only Android has one)
    token = android ? newPhoneToken() : null;
    await createAdminClient().from("profiles").update({
      app_alarms_at: now.toISOString(), app_alarms_until: until.toISOString(), app_seen_at: now.toISOString(),
      ...(token ? { phone_token_hash: phoneTokenHash(token) } : {}),
    }).eq("id", userId);
  }
  const notices = jobs.flatMap((j): PhoneNotice[] => {
    const ev = j.event_id ? eventById.get(j.event_id) : undefined;
    const at = j.run_at.toISOString();
    if (!j.contact_id) {
      if (!ev) return [];
      const t = reminderText(profile.locale, { name: "", daysBefore: j.days_before, age: j.age, event: { kind: ev.kind, title: ev.title, personal: true } });
      return [{ id: j.notice_id, at, ...t, url: "/calendar#dates" }];
    }
    const c = byId.get(j.contact_id);
    if (!c) return [];
    const oc = j.occasion_key ? OCCASIONS.find((o) => o.key === j.occasion_key) ?? null : null;
    const t = reminderText(profile.locale, {
      name: c.nickname || c.full_name, daysBefore: j.days_before, age: j.age,
      giftIdeas: ev || oc ? null : c.gift_ideas, event: ev ? { kind: ev.kind, title: ev.title } : null, occasion: oc,
    });
    // a day or less before a birthday: open the card studio, ready to send a greeting
    return [{ id: j.notice_id, at, ...t, url: !ev && !oc && j.days_before <= 1 ? `/cards?contact=${c.id}` : `/contacts/${c.id}` }];
  });
  return { notices, token };
}
