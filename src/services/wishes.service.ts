// Wish walls. Owner functions take the user's client (RLS keeps walls private); the public ones take the
// service-role client and must only be reached after the caller checked a token.
import type { WishEntry, WishWall } from "@/types/domain";
import { must, viaApp, type Db } from "./client";

/** True once the wall's moment has come (the reveal page may show the wishes). */
export const isRevealed = (w: Pick<WishWall, "reveal_at">) => new Date(w.reveal_at).getTime() <= Date.now();

/** Most wishes one wall takes; with owner approval off this is the spam ceiling. */
export const WALL_MAX = 150;

// ---- owner ----
export async function listWalls(db: Db) {
  return must(await db.from("wish_walls").select("*").order("reveal_at", { ascending: false })) as WishWall[];
}

export async function getWall(db: Db, id: string) {
  return must(await db.from("wish_walls").select("*").eq("id", id).maybeSingle()) as WishWall | null;
}

/** Walls still collecting, or opened in the last two days, with their wish counts (the dashboard card). */
/** Still upcoming, or opened within the last two days: the walls worth showing up front. */
export const isActive = (w: Pick<WishWall, "reveal_at">) => new Date(w.reveal_at).getTime() >= Date.now() - 2 * 86_400_000;

export async function activeWalls(db: Db) {
  const walls = (await listWalls(db)).filter(isActive);
  if (!walls.length) return [];
  const rows = (must(await db.from("wish_entries").select("wall_id, approved").in("wall_id", walls.map((w) => w.id))) ?? []) as { wall_id: string; approved: boolean }[];
  const tally = (id: string, approved: boolean) => rows.filter((r) => r.wall_id === id && r.approved === approved).length;
  return walls.map((w) => ({ ...w, opened: isRevealed(w), count: tally(w.id, true), pending: tally(w.id, false) }));
}

export async function createWall(db: Db, w: Pick<WishWall, "contact_id" | "for_me" | "occasion" | "honoree" | "age" | "card_template_id" | "tune" | "reveal_at" | "require_approval">) {
  const token = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");
  return must(await db.from("wish_walls").insert({ ...w, is_open: true, share_token: token(), reveal_token: token() }).select("id").single()) as { id: string };
}

export async function updateWall(db: Db, id: string, patch: Partial<Pick<WishWall, "reveal_at" | "require_approval" | "is_open">>) {
  must(await db.from("wish_walls").update(patch).eq("id", id));
}

export async function deleteWall(db: Db, id: string) {
  must(await db.from("wish_walls").delete().eq("id", id));
}

export async function listEntries(db: Db, wallId: string, approvedOnly = false) {
  let q = db.from("wish_entries").select("*").eq("wall_id", wallId);
  if (approvedOnly) q = q.eq("approved", true);
  return must(await q.order("created_at")) as WishEntry[];
}

export async function setEntryApproved(db: Db, id: string, approved: boolean) {
  must(await db.from("wish_entries").update({ approved }).eq("id", id));
}

export async function deleteEntry(db: Db, id: string) {
  must(await db.from("wish_entries").delete().eq("id", id));
}

// ---- public (service role) ----
export async function wallByToken(admin: Db, kind: "share_token" | "reveal_token", token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  return must(await admin.from("wish_walls").select("*").eq(kind, token).maybeSingle()) as WishWall | null;
}

export async function countEntries(admin: Db, wallId: string, approvedOnly = false) {
  let q = admin.from("wish_entries").select("id", { count: "exact", head: true }).eq("wall_id", wallId);
  if (approvedOnly) q = q.eq("approved", true);
  const { count, error } = await q;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function addEntry(admin: Db, e: Pick<WishEntry, "wall_id" | "author" | "message" | "sticker" | "photo_path" | "voice_path" | "approved"> & { key_hash: string }) {
  return must(await admin.from("wish_entries").insert({ ...e, loved: false, reply: null }).select("id").single()) as { id: string };
}

/** Deletes a wish only with the writer's key; returns what was deleted (null when id, wall or key don't match). */
export async function takeBackEntry(admin: Db, wallId: string, id: string, key_hash: string) {
  const { data, error } = await admin.from("wish_entries").delete().eq("id", id).eq("wall_id", wallId).eq("key_hash", key_hash).select("photo_path, voice_path").maybeSingle();
  if (error) throw new Error(error.message);
  return data as { photo_path: string | null; voice_path: string | null } | null;
}

/** The birthday person's heart on one wish; the wall id keeps a token from reaching another wall's wishes. */
export async function setLoved(admin: Db, wallId: string, entryId: string, loved: boolean) {
  must(await admin.from("wish_entries").update({ loved }).eq("id", entryId).eq("wall_id", wallId));
}

/** The birthday person's answer under one wish; the wall id keeps a token from reaching another wall's wishes. */
export async function setReply(admin: Db, wallId: string, entryId: string, reply: string | null) {
  must(await admin.from("wish_entries").update({ reply }).eq("id", entryId).eq("wall_id", wallId));
}

export async function setThanks(admin: Db, wallId: string, thanks: string | null) {
  must(await admin.from("wish_walls").update({ thanks }).eq("id", wallId));
}

/** Stamps the first time the honoree opens the wall; true only for the call that stamped it (so one push). */
export async function markSeen(admin: Db, wallId: string) {
  return must(await admin.from("wish_walls").update({ seen_at: new Date().toISOString() }).eq("id", wallId).is("seen_at", null).select("id")).length > 0;
}

export async function uploadWishPhoto(admin: Db, wallId: string, file: Blob) {
  const path = `${wallId}/${crypto.randomUUID()}.jpg`;
  must(await admin.storage.from("wishes").upload(path, file, { contentType: "image/jpeg" }));
  return path;
}

/** The voice note, stored under its real type (the bucket checks it). */
export async function uploadWishVoice(admin: Db, wallId: string, file: Blob, kind: { ext: string; type: string }) {
  const path = `${wallId}/${crypto.randomUUID()}.${kind.ext}`;
  must(await admin.storage.from("wishes").upload(path, new Blob([file], { type: kind.type }), { contentType: kind.type }));
  return path;
}

/** Every file a wish carries (photo, voice), for cleanup. */
export const wishFiles = (e: Pick<WishEntry, "photo_path" | "voice_path">) => [e.photo_path, e.voice_path].filter((p): p is string => !!p);

/** Signed photo and voice URLs by path, for the owner's list and the reveal. */
export async function wishPhotoUrls(admin: Db, entries: WishEntry[]) {
  const paths = entries.flatMap(wishFiles);
  if (!paths.length) return new Map<string, string>();
  const { data } = await admin.storage.from("wishes").createSignedUrls(paths, 6 * 3600);
  return new Map((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path!, viaApp(d.signedUrl!)]));
}
