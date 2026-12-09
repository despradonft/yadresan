import type { Metadata } from "next";
import { cardTitle } from "@/core/index.ts";
import { getDict } from "@/lib/i18n/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { cardBackgroundUrl } from "@/services/content.service";
import { isRevealed, listEntries, wallByToken, wishPhotoUrls } from "@/services/wishes.service";
import type { CardTemplate } from "@/types/domain";
import { Countdown, Reveal } from "./reveal";

type Props = { params: Promise<{ token: string }>; searchParams?: Promise<{ preview?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { t } = await getDict();
  const wall = await wallByToken(createAdminClient(), "reveal_token", (await params).token);
  return { title: wall ? t.walls.waiting.replace("{name}", wall.honoree) : t.walls.notFound, robots: { index: false } };
}

export default async function RevealPage({ params, searchParams }: Props) {
  const { token } = await params;
  const wantsPreview = (await searchParams)?.preview === "1";
  const { t, locale } = await getDict();
  const admin = createAdminClient();
  const wall = await wallByToken(admin, "reveal_token", token);
  if (!wall) return <main className="grid min-h-dvh place-items-center bg-[#131012] p-6 text-white/80">{t.walls.notFound}</main>;

  // Before the moment nothing but the count leaves the server: gating in the browser would ship the wishes early.
  // The wall's owner may look ahead (?preview=1 from their manage page); hearts and thanks stay off then.
  const preview = !isRevealed(wall) && wantsPreview && (await (await createClient()).auth.getUser()).data.user?.id === wall.user_id;
  if (!isRevealed(wall) && !preview) {
    // who wrote, as initials only (what the friends' page shows too): never a word of the wishes
    const authors = [...new Set((await listEntries(admin, wall.id, true)).map((e) => e.author))];
    return <Countdown wallId={wall.id} honoree={wall.honoree} revealAt={wall.reveal_at} count={authors.length} initials={authors.slice(0, 6).map((a) => [...a][0])} />;
  }

  const entries = await listEntries(admin, wall.id, true);
  const photos = await wishPhotoUrls(admin, entries);
  const { data: card } = wall.card_template_id
    ? await admin.from("card_templates").select("*").eq("id", wall.card_template_id).maybeSingle()
    : { data: null };
  const tpl = card as CardTemplate | null;
  const birthday = wall.occasion === "birthday";
  const title = birthday ? cardTitle(locale, "friendly") : t.walls.occasions[wall.occasion].title;
  return (
    <Reveal
      token={token}
      preview={preview}
      thanks={wall.thanks}
      honoree={wall.honoree}
      age={birthday ? wall.age : null}
      title={title}
      tune={wall.tune}
      card={tpl && { width: tpl.width, height: tpl.height, layout: tpl.layout, background: cardBackgroundUrl(admin, tpl.background_path) }}
      wishes={entries.map((e) => ({ id: e.id, author: e.author, message: e.message, sticker: e.sticker, loved: e.loved, photo: e.photo_path ? photos.get(e.photo_path) ?? null : null, voice: e.voice_path ? photos.get(e.voice_path) ?? null : null, reply: e.reply }))}
    />
  );
}
