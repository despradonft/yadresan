import type { Channel, Payment, Profile, ReminderRule, SmsPackage } from "@/types/domain";
import { must, type Db } from "./client";

// ---- profile ----
export async function getProfile(db: Db) {
  return must(await db.from("profiles").select("id, display_name, locale, default_calendar, timezone, theme, default_send_time, telegram_chat_id, rubika_chat_id, sms_credit, phone, avatar_path, accent").single()) as Profile;
}

export async function updateProfile(db: Db, id: string, patch: Partial<Omit<Profile, "id" | "telegram_chat_id" | "rubika_chat_id" | "sms_credit" | "phone">>) {
  must(await db.from("profiles").update(patch).eq("id", id));
}

// ---- SMS credit ----
export async function listSmsPackages(db: Db) {
  return must(await db.from("sms_packages").select("id, sms_count, price_rial").order("sort")) as SmsPackage[];
}

export async function listPayments(db: Db) {
  return must(await db.from("payments").select("id, package_id, sms_count, amount_rial, status, ref_id, created_at").order("created_at", { ascending: false }).limit(10)) as Payment[];
}

export async function startPayment(db: Db, packageId: string, authority: string) {
  must(await db.rpc("start_payment", { p_package: packageId, p_authority: authority }));
}

// ---- reminder rules (contact_id null = defaults) ----
export async function listReminderRules(db: Db, contactId: string | null) {
  const q = db.from("reminder_rules").select("id, contact_id, offset_days, remind_time, channels, enabled").order("offset_days", { ascending: false });
  return must(await (contactId ? q.eq("contact_id", contactId) : q.is("contact_id", null))) as ReminderRule[];
}

export async function upsertReminderRule(db: Db, rule: Omit<ReminderRule, "id"> & { id?: string }) {
  const { id, ...rest } = rule;
  if (id) must(await db.from("reminder_rules").update(rest).eq("id", id));
  else must(await db.from("reminder_rules").insert(rest));
}

export async function deleteReminderRule(db: Db, id: string) {
  must(await db.from("reminder_rules").delete().eq("id", id));
}

// ---- web push ----
export async function savePushSubscription(db: Db, sub: { endpoint: string; p256dh: string; auth: string; user_agent?: string }) {
  must(await db.from("push_subscriptions").upsert(sub, { onConflict: "user_id,endpoint" }));
}

export async function deletePushSubscription(db: Db, endpoint: string) {
  must(await db.from("push_subscriptions").delete().eq("endpoint", endpoint));
}
