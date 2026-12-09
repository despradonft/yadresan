"use server";
// Public endpoint: anyone holding a share link can call this. Everything is checked here, never trusted from the page.
import { createHash, randomBytes } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { notifyOwner } from "@/lib/wall-push";
import { STICKER_PACKS } from "@/app/(app)/cards/sticker-packs";
import { getDict } from "@/lib/i18n/server";
import { createAdminClient } from "@/lib/supabase/admin";
import * as wishes from "@/services/wishes.service";

const STICKERS = new Set(STICKER_PACKS.flatMap((p) => p.items));
const clean = (s: unknown) => String(s ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
const schema = z.object({
  author: z.string().min(1).max(40),
  message: z.string().min(1).max(500),
  sticker: z.string().refine((s) => STICKERS.has(s)).nullable(),
});

/** JPEG or WebP by its first bytes, not by the type the browser claims. */
async function isImage(f: File) {
  const b = new Uint8Array(await f.slice(0, 12).arrayBuffer());
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const webp = String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
  return jpeg || webp;
}

/** A recorded voice note by its first bytes: WebM (Chrome, Firefox), MP4 (Safari) or Ogg. */
async function voiceKind(f: File) {
  const b = new Uint8Array(await f.slice(0, 12).arrayBuffer());
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { ext: "webm", type: "audio/webm" };
  if (String.fromCharCode(...b.slice(4, 8)) === "ftyp") return { ext: "m4a", type: "audio/mp4" };
  if (String.fromCharCode(...b.slice(0, 4)) === "OggS") return { ext: "ogg", type: "audio/ogg" };
  return null;
}

const hash = (key: string) => createHash("sha256").update(key).digest("hex");

export async function addWishAction(token: string, fd: FormData): Promise<{ ok: boolean; pending?: boolean; error?: string; id?: string; key?: string }> {
  const { t } = await getDict();
  // bots fill every field; people never see this one
  if (clean(fd.get("website"))) return { ok: true };
  const admin = createAdminClient();
  const wall = await wishes.wallByToken(admin, "share_token", String(token));
  if (!wall) return { ok: false, error: t.walls.notFound };
  if (!wall.is_open) return { ok: false, error: t.walls.closed };
  const parsed = schema.safeParse({ author: clean(fd.get("author")), message: clean(fd.get("message")), sticker: clean(fd.get("sticker")) || null });
  if (!parsed.success) return { ok: false, error: t.walls.invalid };
  // shortcut: the per-wall cap (plus owner approval) is the only spam limit; add a per-IP window if walls get abused.
  if ((await wishes.countEntries(admin, wall.id)) >= wishes.WALL_MAX) return { ok: false, error: t.walls.full };

  let photo_path: string | null = null;
  const photo = fd.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > 1024 * 1024 || !(await isImage(photo))) return { ok: false, error: t.walls.badPhoto };
    photo_path = await wishes.uploadWishPhoto(admin, wall.id, photo);
  }
  let voice_path: string | null = null;
  const voice = fd.get("voice");
  if (voice instanceof File && voice.size > 0) {
    const kind = voice.size <= 700 * 1024 ? await voiceKind(voice) : null; // ~30 s even at Safari's bitrate
    if (!kind) {
      if (photo_path) await admin.storage.from("wishes").remove([photo_path]);
      return { ok: false, error: t.walls.badVoice };
    }
    voice_path = await wishes.uploadWishVoice(admin, wall.id, voice, kind);
  }
  const key = randomBytes(18).toString("base64url");
  let id: string;
  try {
    ({ id } = await wishes.addEntry(admin, { wall_id: wall.id, ...parsed.data, photo_path, voice_path, approved: !wall.require_approval, key_hash: hash(key) }));
  } catch (e) {
    console.error(e);
    const files = wishes.wishFiles({ photo_path, voice_path });
    if (files.length) await admin.storage.from("wishes").remove(files);
    return { ok: false, error: t.common.error };
  }
  // after the friend's response is sent: a slow push service must not hold up their thank-you screen
  after(async () => notifyOwner(admin, wall, parsed.data.author, await wishes.countEntries(admin, wall.id)).catch((e) => console.error(e)));
  return { ok: true, pending: wall.require_approval, id, key };
}

/** The writer takes their wish back (to fix a typo) while the wall is still sealed; the key from addWishAction is the proof. */
export async function takeBackWishAction(token: string, id: string, key: string): Promise<{ ok: boolean; error?: string }> {
  const { t } = await getDict();
  const admin = createAdminClient();
  const wall = await wishes.wallByToken(admin, "share_token", String(token));
  if (!wall || wishes.isRevealed(wall) || !z.uuid().safeParse(id).success || !/^[\w-]{20,40}$/.test(String(key))) return { ok: false, error: t.walls.cantTakeBack };
  const gone = await wishes.takeBackEntry(admin, wall.id, id, hash(String(key)));
  if (!gone) return { ok: false, error: t.walls.cantTakeBack };
  if (wishes.wishFiles(gone).length) await admin.storage.from("wishes").remove(wishes.wishFiles(gone));
  return { ok: true };
}
