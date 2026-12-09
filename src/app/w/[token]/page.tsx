import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { num } from "@/lib/format";
import { getDict } from "@/lib/i18n/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cardBackgroundUrl } from "@/services/content.service";
import { isRevealed, listEntries, wallByToken, wishPhotoUrls } from "@/services/wishes.service";
import { WishNotes } from "@/app/r/[token]/notes";
import type { WishWall } from "@/types/domain";
import { stickerSrc } from "@/app/(app)/cards/sticker-packs";
import { WishForm } from "./wish-form";
import { MineOnWall } from "./mine-on-wall";
import { AddToCalendar } from "@/app/r/[token]/add-to-calendar";
import { OCCASION_LOOK } from "@/lib/wall-occasion";

type Props = { params: Promise<{ token: string }> };

async function load(token: string) {
  const admin = createAdminClient();
  const wall = await wallByToken(admin, "share_token", token);
  if (!wall) return null;
  const { data: card } = wall.card_template_id
    ? await admin.from("card_templates").select("background_path").eq("id", wall.card_template_id).maybeSingle()
    : { data: null };
  return { admin, wall, bg: card ? cardBackgroundUrl(admin, card.background_path) : null };
}

// Link previews in Telegram/WhatsApp groups: the honoree's name and the wall's card.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { t } = await getDict();
  const w = await load((await params).token);
  if (!w) return { title: t.walls.notFound, robots: { index: false } };
  const title = t.walls.occasions[w.wall.occasion].heading.replace("{name}", w.wall.honoree);
  const description = t.walls.secret.replace("{name}", w.wall.honoree);
  return { title, description, robots: { index: false }, openGraph: { title, description, ...(w.bg && { images: [w.bg] }) } };
}

export default async function WishPage({ params }: Props) {
  const { token } = await params;
  const { t, locale } = await getDict();
  const w = await load(token);
  if (!w) return <Gone text={t.walls.notFound} />;
  const { wall, bg, admin } = w;
  const entries = await listEntries(admin, wall.id, true);
  // Before the moment friends see who wrote, never what; afterwards the wall is the group's (the form says so).
  const authors = [...new Set(entries.map((e) => e.author))];
  const revealed = isRevealed(wall);
  const photos = revealed ? await wishPhotoUrls(admin, entries) : new Map<string, string>();
  const name = (s: string) => s.replace("{name}", wall.honoree);
  const look = OCCASION_LOOK[wall.occasion];
  const heading = name(t.walls.occasions[wall.occasion].heading);
  const shareText = t.walls.shareText.replace("{heading}", heading).replace("{emoji}", look.emoji);
  return (
    <main className="min-h-dvh bg-[#131012] text-white">
      <Hero wall={wall} bg={bg} />
      <div className="relative z-10 mx-auto grid max-w-lg gap-4 px-4 pb-16">
        {!revealed && (
          <p className="flex items-center justify-center gap-1.5 text-center text-sm text-white/70">
            <Lock className="size-3.5" /> {name(t.walls.secret)}
          </p>
        )}
        {authors.length > 0 && (
          <div className="flex items-center justify-center gap-2 text-sm text-white/80">
            <div className="flex -space-x-2 rtl:space-x-reverse">
              {authors.slice(0, 5).map((a, i) => (
                <span key={a} className="grid size-7 place-items-center rounded-full border-2 border-[#131012] text-xs font-bold" style={{ background: AVATAR[i % AVATAR.length] }}>{[...a][0]}</span>
              ))}
            </div>
            {t.walls.sub.replace("{n}", num(authors.length, locale))}
          </div>
        )}
        {revealed && wall.thanks && (
          <figure className="relative mt-2 rounded-3xl bg-gradient-to-br from-[#ce2854] to-[#7a1638] p-5 shadow-[0_20px_50px_-20px_rgba(206,40,84,.8)]">
            <figcaption className="mb-2 flex items-center gap-2 text-sm font-bold text-white/85">💌 {name(t.walls.replied)}</figcaption>
            <blockquote className="whitespace-pre-line text-lg leading-8">{wall.thanks}</blockquote>
          </figure>
        )}
        {!revealed && (wall.is_open ? <WishForm token={token} heading={heading} shareText={shareText} editable /> : <Gone text={t.walls.closed} inline />)}
        {!revealed && <AddToCalendar at={wall.reveal_at} uid={`wall-${wall.id}`} summary={name(t.walls.calFriends)} />}
      </div>
      {revealed && (
        <section className="mx-auto grid max-w-4xl gap-6 px-4 pb-16">
          <h2 className="text-center font-[Lalezar] text-3xl">{name(t.walls.wallOf)}</h2>
          <MineOnWall token={token} honoree={wall.honoree} notes={entries.map((e) => ({ id: e.id, reply: e.reply, loved: e.loved }))} />
          <WishNotes wishes={entries.map((e) => ({ ...e, photo: e.photo_path ? photos.get(e.photo_path) ?? null : null, voice: e.voice_path ? photos.get(e.voice_path) ?? null : null }))} replyBy={wall.honoree}
            corner={(n) => entries.find((e) => e.id === n.id)?.loved && (
              <span title={name(t.walls.lovedBy)} className="absolute bottom-3 end-3 text-lg">❤️</span>
            )} />
          {wall.is_open && (
            <div className="mx-auto grid w-full max-w-lg gap-3">
              <p className="text-center text-sm text-white/60">{t.walls.stillOpen}</p>
              <WishForm token={token} heading={heading} shareText={shareText} />
            </div>
          )}
        </section>
      )}
    </main>
  );
}

const AVATAR = ["#ce2854", "#e08a1e", "#2f9e8f", "#5b6cf0", "#a04ad0"];

function Hero({ wall, bg }: { wall: WishWall; bg: string | null }) {
  return (
    <header className="relative overflow-hidden px-6 pt-10 pb-8 text-center">
      <Shamseh className="pointer-events-none absolute top-[-9rem] left-1/2 w-[46rem] max-w-none -translate-x-1/2 text-white/[0.07] motion-safe:animate-[spin_240s_linear_infinite]" />
      {/* the wall's card, crisp and pinned up like a real one, instead of a blurred backdrop */}
      <div className="relative mx-auto w-44 sm:w-60">
        {/* white print frame: dark cards (gold, night) would otherwise sink into the dark wall */}
        <div className="-rotate-3 rounded-[1.1rem] bg-white p-2 shadow-2xl shadow-black/70">
          {bg
            ? <img src={bg} alt="" width={1080} height={1350} className="aspect-[4/5] w-full rounded-xl object-cover" />
            : <div className="aspect-[4/5] w-full rounded-xl bg-[#ce2854]" />}
        </div>
        <img src={stickerSrc(OCCASION_LOOK[wall.occasion].sticker)} alt="" className="absolute -end-8 -bottom-6 size-20 drop-shadow-xl motion-safe:animate-[float_3s_ease-in-out_infinite]" />
      </div>
      <h1 className="relative mt-8 font-[Lalezar] text-5xl leading-tight sm:text-6xl">{wall.honoree}</h1>
    </header>
  );
}

/** Persian sun medallion (shamseh) drawn in hairlines: two 16-point star rings and a petal band. */
function Shamseh({ className }: { className?: string }) {
  const star = (n: number, r1: number, r2: number) =>
    Array.from({ length: n * 2 }, (_, i) => {
      const a = (Math.PI * i) / n, r = i % 2 ? r2 : r1;
      return `${(200 + r * Math.sin(a)).toFixed(1)},${(200 - r * Math.cos(a)).toFixed(1)}`;
    }).join(" ");
  return (
    <svg viewBox="0 0 400 400" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="0.8">
      {[196, 150, 70, 34].map((r) => <circle key={r} cx="200" cy="200" r={r} />)}
      <polygon points={star(16, 190, 156)} />
      <polygon points={star(16, 146, 112)} />
      <polygon points={star(8, 66, 40)} />
      {Array.from({ length: 24 }, (_, i) => <ellipse key={i} cx="200" cy="110" rx="9" ry="34" transform={`rotate(${i * 15} 200 200)`} />)}
    </svg>
  );
}

function Gone({ text, inline }: { text: string; inline?: boolean }) {
  const box = <p className="rounded-2xl border border-white/15 bg-white/5 p-6 text-center text-white/80">{text}</p>;
  return inline ? box : <main className="grid min-h-dvh place-items-center bg-[#131012] p-6">{box}</main>;
}
