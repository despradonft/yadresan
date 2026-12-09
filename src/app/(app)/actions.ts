"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/components/form";
import { getDict } from "@/lib/i18n/server";
import { isDemo } from "@/lib/supabase/demo";
import { requireUser } from "@/lib/supabase/server";
import { requestPayment } from "@/lib/zarinpal";
import * as contacts from "@/services/contacts.service";
import * as content from "@/services/content.service";
import * as settings from "@/services/settings.service";
import * as wishes from "@/services/wishes.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { newPhoneToken, phoneTokenHash } from "@/lib/phone-token";
import { ANDROID_MAX, calendarMonthLength, OCCASIONS, PHONE_HORIZON_DAYS, PHONE_MAX, phoneJobs, planJobs, reminderText, gregorianToJalali, localDate, nextBirthday, parseTime, pickCard, toneFor, zonedTimeToUtc } from "@/core/index.ts";
import { TUNES } from "@/lib/tunes";
import { OCCUPATIONS } from "@/core/occasions/people.ts";
import { ACCENTS, EVENT_KINDS, GENDERS, RELATIONS, TONES, USER_CHANNELS, WALL_OCCASIONS, type ContactInput } from "@/types/domain";
import { OCCASION_LOOK } from "@/lib/wall-occasion";
import { maxDayOf } from "@/lib/format";

// ---------- helpers ----------
const latin = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const str = (fd: FormData, k: string) => latin(String(fd.get(k) ?? "")).trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;
const raw = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null; // keeps Persian digits (free text)

async function run(fn: () => Promise<unknown>): Promise<ActionResult> {
  const { t } = await getDict();
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    const msg = e instanceof z.ZodError ? e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("، ") : (e as Error).message;
    if (msg === "invalid_birth_date") return { ok: false, error: t.contacts.invalidDate };
    console.error(e);
    return { ok: false, error: msg || t.common.error };
  }
}

const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/);
const uuid = z.uuid();

// ---------- contacts ----------
const contactSchema = z.object({
  full_name: z.string().min(1).max(120),
  nickname: z.string().max(60).nullable(),
  gender: z.enum(GENDERS),
  relation: z.enum(RELATIONS),
  birth_calendar: z.enum(["jalali", "gregorian"]),
  birth_year: z.number().int().nullable(),
  birth_month: z.number().int().min(1).max(12),
  birth_day: z.number().int().min(1).max(31),
  phone: z.string().regex(/^\+?[0-9]{6,15}$/).nullable(),
  email: z.email().max(254).nullable(),
  telegram_username: z.string().regex(/^[A-Za-z0-9_]{5,32}$/).nullable(),
  telegram_chat_id: z.number().int().nullable(),
  gift_ideas: z.string().max(4000).nullable(),
  notes: z.string().max(4000).nullable(),
  preferred_tone: z.enum(TONES).nullable(),
  occupation: z.enum(OCCUPATIONS).nullable(),
});

function parseContact(fd: FormData): ContactInput {
  const yearUnknown = fd.get("year_unknown") === "on";
  const phone = opt(fd, "phone")?.replace(/[\s\-()]/g, "") ?? null;
  const chat = opt(fd, "telegram_chat_id");
  return contactSchema.parse({
    full_name: raw(fd, "full_name") ?? "",
    nickname: raw(fd, "nickname"),
    gender: str(fd, "gender") || "unspecified",
    relation: str(fd, "relation") || "friend",
    birth_calendar: str(fd, "birth_calendar"),
    birth_year: yearUnknown || !str(fd, "birth_year") ? null : Number(str(fd, "birth_year")),
    birth_month: Number(str(fd, "birth_month")),
    birth_day: Number(str(fd, "birth_day")),
    phone,
    email: opt(fd, "email")?.toLowerCase() ?? null,
    telegram_username: opt(fd, "telegram_username")?.replace(/^@/, "") ?? null,
    telegram_chat_id: chat ? Number(chat) : null,
    gift_ideas: raw(fd, "gift_ideas"),
    notes: raw(fd, "notes"),
    preferred_tone: str(fd, "preferred_tone") || null,
    occupation: str(fd, "occupation") || null,
  }) as ContactInput;
}

export async function createContactAction(fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  let id = "";
  const r = await run(async () => {
    const c = await contacts.createContact(supabase, parseContact(fd));
    id = c.id;
    await saveAvatarIfAny(fd, user.id, c.id, supabase);
  });
  if (r.ok) redirect(`/contacts/${id}`);
  return r;
}

export async function updateContactAction(id: string, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  return run(async () => {
    await contacts.updateContact(supabase, uuid.parse(id), { ...parseContact(fd), is_archived: fd.get("is_archived") === "on" });
    await saveAvatarIfAny(fd, user.id, id, supabase);
  });
}

async function saveAvatarIfAny(fd: FormData, userId: string, contactId: string, supabase: Awaited<ReturnType<typeof requireUser>>["supabase"]) {
  const file = fd.get("avatar");
  if (!(file instanceof File) || file.size === 0) return;
  if (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("avatar: jpeg/png/webp ≤ 5MB");
  const path = await content.uploadAvatar(supabase, userId, contactId, file, file.type.split("/")[1]);
  await contacts.updateContact(supabase, contactId, { avatar_path: path });
}

export async function deleteContactAction(id: string) {
  const { supabase } = await requireUser();
  const r = await run(() => contacts.deleteContact(supabase, uuid.parse(id)));
  if (r.ok) redirect("/contacts");
  return r;
}

const birthDateSchema = z.object({
  calendar: z.enum(["jalali", "gregorian"]), year: z.number().int().nullable(),
  month: z.number().int().min(1).max(12), day: z.number().int().min(1).max(31),
});

export async function importContactsAction(rows: ContactInput[], anniversaries: unknown[] = []): Promise<ActionResult & { inserted?: number; rejected?: number; duplicates?: number }> {
  const { supabase } = await requireUser();
  const parsed = z.array(contactSchema).max(5000).safeParse(rows);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  const ann = z.array(birthDateSchema.nullable()).max(5000).safeParse(anniversaries);
  if (!ann.success) return { ok: false, error: ann.error.issues[0]?.message };
  try {
    const res = await contacts.importContacts(supabase, parsed.data as ContactInput[], ann.data);
    return { ok: true, ...res };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// ---------- reminders ----------
export async function saveReminderRuleAction(fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireUser();
  return run(() => settings.upsertReminderRule(supabase, {
    id: opt(fd, "id") ?? undefined,
    contact_id: opt(fd, "contact_id"),
    offset_days: z.number().int().min(0).max(60).parse(Number(str(fd, "offset_days"))),
    remind_time: time.parse(str(fd, "remind_time")),
    channels: z.array(z.enum(USER_CHANNELS)).min(1).parse(fd.getAll("channels")),
    enabled: fd.get("enabled") !== "off",
  }));
}

export async function deleteReminderRuleAction(id: string) {
  const { supabase } = await requireUser();
  return run(() => settings.deleteReminderRule(supabase, uuid.parse(id)));
}

// ---------- contact events ----------
/** contactId null: one of the user's own dates (wedding, a card's expiry...). */
export async function saveEventAction(contactId: string | null, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const personal = contactId === null;
  const kind = z.enum(personal ? EVENT_KINDS : ["anniversary", "first_meet", "memorial", "custom"]).parse(str(fd, "kind"));
  const expiry = kind === "expiry";
  // whose memorial / which card is part of the date itself when no contact says it
  const needsTitle = kind === "custom" || (personal && (kind === "memorial" || expiry));
  const calendar = z.enum(["jalali", "gregorian"]).parse(str(fd, "calendar"));
  const year = str(fd, "year") || expiry ? z.number().int().min(1300).max(2200).parse(Number(str(fd, "year"))) : null;
  const month = z.number().int().min(1).max(12).parse(Number(str(fd, "month")));
  return run(() => contacts.saveEvent(supabase, {
    id: opt(fd, "id") ? uuid.parse(str(fd, "id")) : undefined,
    contact_id: personal ? null : uuid.parse(contactId),
    kind,
    once: expiry,
    // label only, e.g. «کارت ملت»: the form says not to type a card number
    title: needsTitle ? z.string().trim().min(1).max(60).parse(raw(fd, "title") ?? "") : null,
    calendar, year, month,
    // a card expires at the end of its month (cards print only month/year)
    day: expiry ? calendarMonthLength(calendar, year!, month) : z.number().int().min(1).max(31).parse(Number(str(fd, "day"))),
  }));
}

export async function deleteEventAction(id: string) {
  const { supabase } = await requireUser();
  return run(() => contacts.deleteEvent(supabase, uuid.parse(id)));
}

// ---------- templates ----------
export async function saveTemplateAction(fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireUser();
  return run(() => content.saveTemplate(supabase, {
    id: opt(fd, "id") ?? undefined,
    locale: z.enum(["fa", "en"]).parse(str(fd, "locale")),
    tone: z.enum(TONES).parse(str(fd, "tone")),
    relation: str(fd, "relation") ? z.enum(RELATIONS).parse(str(fd, "relation")) : null,
    title: z.string().max(80).nullable().parse(raw(fd, "title")),
    body: z.string().min(1).max(2000).parse(raw(fd, "body") ?? ""),
  }));
}

export async function deleteTemplateAction(id: string) {
  const { supabase } = await requireUser();
  return run(() => content.deleteTemplate(supabase, uuid.parse(id)));
}

// ---------- card templates ----------
const layoutSchema = z.object({
  text: z.array(z.object({
    bind: z.enum(["name", "message", "age", "title", "custom"]),
    text: z.string().max(200).optional(),
    x: z.number(), y: z.number(), size: z.number().min(8).max(400),
    color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
    font: z.string().max(40).optional(), weight: z.number().optional(),
    align: z.enum(["start", "center", "end"]).optional(), maxWidth: z.number().optional(),
  })).max(10),
});

export async function saveCardTemplateAction(fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  return run(async () => {
    const file = fd.get("background");
    let background_path = opt(fd, "background_path");
    if (file instanceof File && file.size > 0) {
      if (file.size > 10 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("background: jpeg/png/webp ≤ 10MB");
      background_path = await content.uploadCardBackground(supabase, user.id, file, file.type.split("/")[1]);
    }
    if (!background_path) throw new Error("background required");
    await content.saveCardTemplate(supabase, {
      id: opt(fd, "id") ?? undefined,
      name: z.string().min(1).max(80).parse(raw(fd, "name") ?? ""),
      background_path,
      width: z.number().int().min(200).max(4096).parse(Number(str(fd, "width"))),
      height: z.number().int().min(200).max(4096).parse(Number(str(fd, "height"))),
      layout: layoutSchema.parse(JSON.parse(str(fd, "layout") || "{}")),
    });
  });
}

export async function deleteCardTemplateAction(id: string) {
  const { supabase } = await requireUser();
  return run(() => content.deleteCardTemplate(supabase, uuid.parse(id)));
}

// ---------- wish walls ----------
export async function createWallAction(fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const { t } = await getDict();
  let id = "";
  const r = await run(async () => {
    const forMe = str(fd, "target") === "me";
    const occasion = z.enum(WALL_OCCASIONS).parse(str(fd, "occasion") || "birthday");
    const when = z.enum(["auto", "date", "now"]).parse(str(fd, "when") || "auto");
    const profile = await settings.getProfile(supabase);
    const today = localDate(new Date(), profile.timezone);
    const c = forMe ? null : await contacts.getContact(supabase, uuid.parse(str(fd, "target")));
    if (!forMe && !c) throw new Error("not found");
    const birthday = c && occasion === "birthday" ? nextBirthday(contacts.toBirthDate(c), today) : null;

    // hour of opening (a party at 20:00); a date today whose hour has passed opens at once
    const at = str(fd, "time") || "00:00";
    parseTime(at);
    let reveal: Date;
    if (when === "now") reveal = new Date();
    else if (when === "auto") {
      if (!birthday) throw new Error(t.walls.needBirthday);
      reveal = zonedTimeToUtc(birthday.date, at, profile.timezone);
    } else {
      // the next time this month/day comes round, in the user's calendar
      const month = z.coerce.number().int().min(1).max(12).parse(str(fd, "month"));
      const day = Math.min(z.coerce.number().int().min(1).max(31).parse(str(fd, "day")), maxDayOf(profile.default_calendar, month));
      reveal = zonedTimeToUtc(nextBirthday({ calendar: profile.default_calendar, year: null, month, day }, today).date, at, profile.timezone);
    }

    const cards = await content.listCardTemplates(supabase);
    const look = OCCASION_LOOK[occasion].card;
    const autoCard = birthday && c
      ? pickCard(cards, toneFor(c.relation, c.preferred_tone), c.id, gregorianToJalali(birthday.date).m)
      : cards.find((x) => x.user_id === null && x.background_path.endsWith(`/${look || "balloons.png"}`));
    ({ id } = await wishes.createWall(supabase, {
      contact_id: c?.id ?? null, for_me: forMe, occasion,
      honoree: forMe ? (profile.display_name || t.walls.me) : c!.nickname || c!.full_name,
      age: birthday?.age ?? null,
      card_template_id: uuid.nullable().parse(opt(fd, "card_template_id")) ?? autoCard?.id ?? null,
      tune: z.enum(TUNES).nullable().parse(opt(fd, "tune")),
      reveal_at: reveal.toISOString(),
      // the owner of their own wall can't read the wishes before it opens, so there is nothing to approve
      require_approval: !forMe && fd.get("require_approval") === "on",
    }));
  });
  if (r.ok) redirect(`/walls/${id}`);
  return r;
}

export async function updateWallAction(id: string, patch: { is_open?: boolean; require_approval?: boolean; openNow?: boolean }) {
  const { supabase } = await requireUser();
  const { openNow, ...rest } = z.object({ is_open: z.boolean().optional(), require_approval: z.boolean().optional(), openNow: z.boolean().optional() }).parse(patch);
  return run(() => wishes.updateWall(supabase, uuid.parse(id), { ...rest, ...(openNow && { reveal_at: new Date().toISOString() }) }));
}

export async function deleteWallAction(id: string) {
  const { supabase } = await requireUser();
  const r = await run(async () => {
    const photos = (await wishes.listEntries(supabase, uuid.parse(id))).flatMap(wishes.wishFiles);
    await wishes.deleteWall(supabase, id);
    if (photos.length) await createAdminClient().storage.from("wishes").remove(photos);
  });
  if (r.ok) redirect("/walls");
  return r;
}

export async function approveWishAction(id: string, approved: boolean) {
  const { supabase } = await requireUser();
  return run(() => wishes.setEntryApproved(supabase, uuid.parse(id), approved));
}

export async function deleteWishAction(id: string) {
  const { supabase } = await requireUser();
  return run(async () => {
    // read through RLS first: only the wall's owner gets the row, so only they can remove its photo
    const { data } = await supabase.from("wish_entries").select("photo_path, voice_path").eq("id", uuid.parse(id)).maybeSingle();
    if (!data) throw new Error("not found");
    await wishes.deleteEntry(supabase, id);
    if (wishes.wishFiles(data).length) await createAdminClient().storage.from("wishes").remove(wishes.wishFiles(data));
  });
}

// ---------- jobs ----------
export async function cancelJobAction(id: string) {
  const { supabase } = await requireUser();
  return run(() => content.cancelJob(supabase, uuid.parse(id)));
}

// ---------- settings ----------
export async function saveProfileAction(fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const r = await run(async () => {
    const tz = str(fd, "timezone");
    if (!Intl.supportedValuesOf("timeZone").includes(tz) && tz !== "UTC") throw new Error("invalid timezone");
    await settings.updateProfile(supabase, user.id, {
      locale: z.enum(["fa", "en"]).parse(str(fd, "locale")),
      default_calendar: z.enum(["jalali", "gregorian"]).parse(str(fd, "default_calendar")),
      timezone: tz,
      theme: z.enum(["system", "light", "dark"]).parse(str(fd, "theme")),
      default_send_time: time.parse(str(fd, "default_send_time")),
    });
  });
  if (r.ok) (await cookies()).set("locale", str(fd, "locale"), { path: "/", maxAge: 31536000, sameSite: "lax" });
  return r;
}

/** Name, photo and accent color: the onboarding step after the first phone sign-in, and the settings "my account" card. */
export async function saveIdentityAction(fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const r = await run(async () => {
    const patch: Parameters<typeof settings.updateProfile>[2] = {
      display_name: z.string().min(1).max(100).parse(raw(fd, "display_name")),
      accent: z.enum(ACCENTS).parse(str(fd, "accent")),
    };
    const file = fd.get("avatar");
    if (file instanceof File && file.size > 0) {
      if (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("avatar: jpeg/png/webp ≤ 5MB");
      patch.avatar_path = await content.uploadAvatar(supabase, user.id, "me", file, file.type.split("/")[1]);
    }
    await settings.updateProfile(supabase, user.id, patch);
  });
  if (r.ok && fd.get("next") === "dashboard") redirect("/dashboard");
  return r;
}

// ---------- SMS credit (Zarinpal) ----------
/** Starts a Zarinpal payment for a package and returns the gateway page to open. */
export async function buySmsAction(packageId: string): Promise<ActionResult & { url?: string }> {
  const { supabase, user } = await requireUser();
  const { t } = await getDict();
  try {
    const pkg = (await settings.listSmsPackages(supabase)).find((p) => p.id === z.string().max(30).parse(packageId));
    if (!pkg) return { ok: false, error: t.common.error };
    const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    if (isDemo) {
      // shortcut: demo mode has no gateway; the purchase completes on the spot.
      const authority = `DEMO${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
      await settings.startPayment(supabase, pkg.id, authority);
      return { ok: true, url: `/api/pay/callback?Authority=${authority}&Status=OK` };
    }
    const { authority, url } = await requestPayment({
      amountRial: pkg.price_rial, callbackUrl: `${base}/api/pay/callback`, email: user.email,
      description: `${t.sms.packageName} ${pkg.sms_count}`,
    });
    await settings.startPayment(supabase, pkg.id, authority);
    return { ok: true, url };
  } catch (e) {
    console.error(e);
    return { ok: false, error: t.sms.gatewayError };
  }
}

export type PhoneNotice = { id: number; at: string; title: string; body: string; url: string };

/**
 * The next reminders for the phone app to schedule as local notifications: the same planner and wording as
 * the server's scheduler (supabase/functions/scheduler-tick), notification channel only, ~two months ahead.
 */
export async function phoneRemindersAction(platform: string = "ios"): Promise<{ notices: PhoneNotice[]; token: string | null }> {
  const android = platform === "android"; // untrusted input: anything else gets the small iOS budget
  const max = android ? ANDROID_MAX : PHONE_MAX;
  const { supabase, user } = await requireUser();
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
    }).eq("id", user.id);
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

/** The phone shows nothing (notifications not allowed, or logged out there): the scheduler emails everything again. */
export async function phoneAlarmsOffAction() {
  const { user } = await requireUser();
  if (isDemo) return;
  await createAdminClient().from("profiles").update({ app_alarms_until: null, phone_token_hash: null }).eq("id", user.id);
}

/**
 * Deletes the account for good. Rows go with the auth user (every table cascades from auth.users);
 * storage files do not, so they are removed first: avatars, card backgrounds and sent cards under {uid}/, wall media under {wallId}/.
 */
export async function deleteAccountAction(fd: FormData): Promise<ActionResult> {
  const { t } = await getDict();
  if (String(fd.get("confirm") ?? "").trim() !== t.settings.deleteWord) return { ok: false, error: t.settings.deleteMismatch };
  if (isDemo) return { ok: false, error: t.settings.deleteDemo };
  const { supabase, user } = await requireUser();
  const admin = createAdminClient();
  const walls = (await supabase.from("wish_walls").select("id")).data ?? [];
  const folders: [string, string][] = [["avatars", user.id], ["card-templates", user.id], ["cards", user.id], ...walls.map((w: { id: string }) => ["wishes", w.id] as [string, string])];
  for (const [bucket, dir] of folders) {
    const { data } = await admin.storage.from(bucket).list(dir, { limit: 1000 });
    if (data?.length) await admin.storage.from(bucket).remove(data.map((f) => `${dir}/${f.name}`));
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { ok: false, error: t.common.error };
  await supabase.auth.signOut();
  redirect("/login");
}

export async function savePushSubscriptionAction(sub: { endpoint: string; p256dh: string; auth: string; user_agent?: string }) {
  const { supabase } = await requireUser();
  return run(() => settings.savePushSubscription(supabase, z.object({
    endpoint: z.url().startsWith("https://").max(1024), p256dh: z.string().max(256), auth: z.string().max(256), user_agent: z.string().max(512).optional(),
  }).parse(sub)));
}

/**
 * Sends a real push through the push service to this device, so "test" proves the whole path the reminders take.
 * "no_server_push" = VAPID keys not set here (demo/dev): the client then shows a local notification instead.
 */
export async function sendTestPushAction(endpoint: string): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const { VAPID_PRIVATE_KEY, VAPID_SUBJECT, NEXT_PUBLIC_VAPID_PUBLIC_KEY } = process.env;
  if (isDemo || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT || !NEXT_PUBLIC_VAPID_PUBLIC_KEY) return { ok: false, error: "no_server_push" };
  // RLS: only the signed-in user's own subscription row comes back.
  const { data: sub } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth").eq("endpoint", endpoint).maybeSingle();
  if (!sub) return { ok: false, error: "expired" };
  const { t } = await getDict();
  const webpush = (await import("web-push")).default;
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify({ title: `🎂 ${t.appName}`, body: t.settings.pushTestBody, url: "/settings" }),
      { vapidDetails: { subject: VAPID_SUBJECT, publicKey: NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY }, TTL: 60 },
    );
    return { ok: true };
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    // 404/410: the browser dropped this subscription; reminders would silently go nowhere, so forget it and say so.
    if (code === 404 || code === 410) {
      await settings.deletePushSubscription(supabase, endpoint);
      return { ok: false, error: "expired" };
    }
    return { ok: false, error: (e as Error).message };
  }
}

export async function deletePushSubscriptionAction(endpoint: string) {
  const { supabase } = await requireUser();
  return run(() => settings.deletePushSubscription(supabase, endpoint));
}
