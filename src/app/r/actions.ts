"use server";
// Public endpoints for the birthday person: holding the reveal link is the only credential, so every call
// re-checks the token and that the wall has opened.
import { after } from "next/server";
import { z } from "zod";
import { notifySeen } from "@/lib/wall-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import * as wishes from "@/services/wishes.service";

async function revealedWall(token: string) {
  const admin = createAdminClient();
  const wall = await wishes.wallByToken(admin, "reveal_token", String(token));
  return wall && wishes.isRevealed(wall) ? { admin, wall } : null;
}

export async function loveWishAction(token: string, entryId: string, loved: boolean): Promise<{ ok: boolean }> {
  const id = z.uuid().safeParse(entryId);
  const w = await revealedWall(token);
  if (!w || !id.success) return { ok: false };
  await wishes.setLoved(w.admin, w.wall.id, id.data, loved === true);
  return { ok: true };
}

export async function thanksAction(token: string, text: string): Promise<{ ok: boolean }> {
  const t = z.string().max(300).safeParse(String(text ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim());
  const w = await revealedWall(token);
  if (!w || !t.success) return { ok: false };
  await wishes.setThanks(w.admin, w.wall.id, t.data || null);
  return { ok: true };
}

/** The honoree tapped the gift open. Called from the browser, not on page load, so link-preview bots don't count. */
export async function seenAction(token: string): Promise<void> {
  const w = await revealedWall(token);
  if (!w || w.wall.for_me || w.wall.seen_at) return;
  // the organizer peeking at the reveal link isn't the honoree seeing it
  if ((await (await createClient()).auth.getUser()).data.user?.id === w.wall.user_id) return;
  if (await wishes.markSeen(w.admin, w.wall.id)) after(() => notifySeen(w.admin, w.wall).catch((e) => console.error(e)));
}

export async function replyWishAction(token: string, entryId: string, text: string): Promise<{ ok: boolean }> {
  const id = z.uuid().safeParse(entryId);
  const r = z.string().max(200).safeParse(String(text ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim());
  const w = await revealedWall(token);
  if (!w || !id.success || !r.success) return { ok: false };
  await wishes.setReply(w.admin, w.wall.id, id.data, r.data || null);
  return { ok: true };
}
