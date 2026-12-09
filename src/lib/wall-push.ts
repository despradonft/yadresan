import "server-only";
// Tells a wall's owner on their devices that friends are writing, so they come back to approve and share again.
import type { SupabaseClient } from "@supabase/supabase-js";
import { dictionaries } from "@/lib/i18n/dict";
import { isDemo } from "@/lib/supabase/demo";
import type { Locale, WishWall } from "@/types/domain";

const QUIET_MS = 15 * 60_000;

export async function notifyOwner(admin: SupabaseClient, wall: WishWall & { notified_at?: string | null }, author: string, count: number) {
  const { VAPID_PRIVATE_KEY, VAPID_SUBJECT, NEXT_PUBLIC_VAPID_PUBLIC_KEY } = process.env;
  if (isDemo || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT || !NEXT_PUBLIC_VAPID_PUBLIC_KEY) return;
  // one push per quiet window: a busy group chat would otherwise buzz the phone for every wish
  if (wall.notified_at && Date.now() - new Date(wall.notified_at).getTime() < QUIET_MS) return;
  await admin.from("wish_walls").update({ notified_at: new Date().toISOString() }).eq("id", wall.id);

  await push(admin, wall.user_id, (t, locale) => ({
    title: t.walls.pushTitle.replace("{name}", wall.honoree),
    body: t.walls.pushBody.replace("{author}", author).replace("{n}", count.toLocaleString(locale === "en" ? "en" : "fa-IR")) + (wall.require_approval ? ` · ${t.walls.pushPending}` : ""),
    url: `/walls/${wall.id}`,
    tag: `wall-${wall.id}`, // same tag: a newer notice replaces the older one instead of stacking
  }));
}

/** One push when the honoree first opens the wall: the moment the organizer was waiting for. */
export async function notifySeen(admin: SupabaseClient, wall: WishWall) {
  await push(admin, wall.user_id, (t) => ({ title: t.walls.seenPush.replace("{name}", wall.honoree), body: t.walls.seenPushBody, url: `/walls/${wall.id}`, tag: `wall-${wall.id}` }));
}

type Payload = { title: string; body: string; url: string; tag: string };

async function push(admin: SupabaseClient, userId: string, build: (t: (typeof dictionaries)[Locale], locale: Locale) => Payload) {
  const { VAPID_PRIVATE_KEY, VAPID_SUBJECT, NEXT_PUBLIC_VAPID_PUBLIC_KEY } = process.env;
  if (isDemo || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT || !NEXT_PUBLIC_VAPID_PUBLIC_KEY) return;
  const [{ data: subs }, { data: profile }] = await Promise.all([
    admin.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", userId),
    admin.from("profiles").select("locale").eq("id", userId).maybeSingle(),
  ]);
  if (!subs?.length) return;
  const locale = (profile?.locale as Locale) ?? "fa";
  const payload = JSON.stringify(build(dictionaries[locale], locale));
  const webpush = (await import("web-push")).default;
  const vapidDetails = { subject: VAPID_SUBJECT, publicKey: NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY };
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { vapidDetails, TTL: 3600 });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("endpoint", s.endpoint); // the browser dropped it
      else console.error("wall push", e);
    }
  }));
}
