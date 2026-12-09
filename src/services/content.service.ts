import type { CardTemplate, JobStatus, MessageTemplate, ScheduledJob } from "@/types/domain";
import { must, viaApp, type Db } from "./client";

// ---- message templates ----
export async function listTemplates(db: Db) {
  return must(await db.from("message_templates").select("*").eq("is_active", true).order("locale").order("tone")) as MessageTemplate[];
}

export async function saveTemplate(db: Db, t: Pick<MessageTemplate, "locale" | "tone" | "relation" | "title" | "body"> & { id?: string }) {
  const { id, ...rest } = t;
  if (id) must(await db.from("message_templates").update(rest).eq("id", id));
  else must(await db.from("message_templates").insert(rest));
}

export async function deleteTemplate(db: Db, id: string) {
  must(await db.from("message_templates").delete().eq("id", id));
}

// ---- card templates ----
export async function listCardTemplates(db: Db) {
  return must(await db.from("card_templates").select("*").eq("is_active", true).order("created_at")) as CardTemplate[];
}

export async function saveCardTemplate(db: Db, t: Omit<CardTemplate, "id" | "user_id" | "is_active"> & { id?: string }) {
  const { id, ...rest } = t;
  if (id) must(await db.from("card_templates").update(rest).eq("id", id));
  else must(await db.from("card_templates").insert(rest));
}

export async function deleteCardTemplate(db: Db, id: string) {
  must(await db.from("card_templates").delete().eq("id", id));
}

// ---- jobs ----
export async function listJobs(db: Db, opts: { upcoming: boolean; limit?: number }) {
  const now = new Date().toISOString();
  let q = db.from("scheduled_jobs").select("id, source_type, contact_id, channel, occurrence_date, run_at, status, payload, attempts, last_error, sent_at");
  q = opts.upcoming
    ? q.in("status", ["pending", "processing"]).order("run_at")
    : q.or(`status.in.(sent,failed,cancelled,skipped),run_at.lt.${now}`).order("run_at", { ascending: false });
  return must(await q.limit(opts.limit ?? 100)) as ScheduledJob[];
}

export async function cancelJob(db: Db, id: string) {
  must(await db.from("scheduled_jobs").update({ status: "cancelled" }).eq("id", id));
}

// ---- storage ----
export async function uploadAvatar(db: Db, userId: string, contactId: string, file: Blob, ext: string) {
  const path = `${userId}/${contactId}-${Date.now()}.${ext}`;
  must(await db.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type }));
  return path;
}

export async function signedAvatarUrls(db: Db, paths: string[]) {
  if (!paths.length) return new Map<string, string>();
  const { data } = await db.storage.from("avatars").createSignedUrls(paths, 3600);
  return new Map((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path!, viaApp(d.signedUrl!)]));
}

export async function uploadCardBackground(db: Db, userId: string, file: Blob, ext: string) {
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  must(await db.storage.from("card-templates").upload(path, file, { contentType: file.type }));
  return path;
}

export const cardBackgroundUrl = (db: Db, path: string) => viaApp(db.storage.from("card-templates").getPublicUrl(path).data.publicUrl);

// ---- export / backup ----
export async function exportAll(db: Db) {
  const tables = ["profiles", "contacts", "contact_events", "reminder_rules", "message_templates", "card_templates", "scheduled_jobs"] as const;
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), version: 1 };
  for (const t of tables) {
    let q = db.from(t).select("*");
    if (t === "message_templates" || t === "card_templates") q = q.not("user_id", "is", null);
    out[t] = must(await q);
  }
  return out;
}
