import { Check, EyeOff, Lock, LockOpen, PartyPopper, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/form";
import { PageHeader } from "@/components/layout/app-nav";
import { LinkButton } from "@/components/link-button";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, num } from "@/lib/format";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { getProfile } from "@/services/settings.service";
import { getWall, isRevealed, listEntries, wishPhotoUrls } from "@/services/wishes.service";
import { stickerSrc } from "../../cards/sticker-packs";
import { approveWishAction, deleteWallAction, deleteWishAction, updateWallAction } from "../../actions";
import { WallLink } from "../wall-links";
import { OCCASION_LOOK } from "@/lib/wall-occasion";

export const generateMetadata = pageTitle((t) => t.nav.walls);

export default async function WallPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireUser();
  const { t, locale } = await getDict();
  const wall = await getWall(supabase, id); // RLS: someone else's wall reads as missing
  if (!wall) notFound();
  const [profile, entries] = await Promise.all([getProfile(supabase), listEntries(supabase, id)]);
  const photos = await wishPhotoUrls(createAdminClient(), entries);
  const opened = isRevealed(wall);
  const n = (s: string) => s.replaceAll("{name}", wall.honoree);
  const emoji = OCCASION_LOOK[wall.occasion].emoji;
  const shareText = wall.for_me
    ? t.walls.shareTextMine.replace("{emoji}", emoji)
    : t.walls.shareText.replace("{heading}", n(t.walls.occasions[wall.occasion].heading)).replace("{emoji}", emoji);
  // your own wall keeps its words a surprise for you too, until it opens
  const sealed = wall.for_me && !opened;

  return (
    <>
      <PageHeader
        title={`${t.walls.title} · ${wall.honoree}`}
        subtitle={`${opened ? t.walls.opened : t.walls.opensAt} ${formatDateTime(wall.reveal_at, locale, profile.timezone)} · ${t.walls.count.replace("{n}", num(entries.filter((e) => e.approved).length, locale))}`}
      >
        {wall.for_me
          ? <LinkButton href={`/r/${wall.reveal_token}`} target="_blank" variant="outline"><Sparkles /> {t.walls.myWall}</LinkButton>
          : <LinkButton href={`/r/${wall.reveal_token}?preview=1`} target="_blank" variant="outline"><Sparkles /> {t.walls.preview}</LinkButton>}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <section className="grid content-start gap-3 lg:order-2">
          <WallLink path={`/w/${wall.share_token}`} title={t.walls.shareLink} hint={t.walls.shareHint} text={shareText} />
          {!opened && wall.is_open && entries.length > 0 && (
            // a second push into the group chat, with how many already wrote: the usual way the last few get written
            <WallLink path={`/w/${wall.share_token}`} title={t.walls.nudge} hint={t.walls.nudgeHint}
              text={n(t.walls.nudgeText).replace("{n}", num(new Set(entries.map((e) => e.author)).size, locale)).replace("{at}", formatDateTime(wall.reveal_at, locale, profile.timezone))} />
          )}
          {wall.for_me
            ? <WallLink path={`/r/${wall.reveal_token}`} title={t.walls.myLink} hint={t.walls.myHint} text="" />
            : <WallLink path={`/r/${wall.reveal_token}`} title={n(t.walls.revealLink)} hint={n(t.walls.revealHint)} text={n(t.walls.revealText)} />}
          <div className="flex flex-wrap gap-2">
            {!opened && (
              <ActionButton action={updateWallAction.bind(null, wall.id, { openNow: true })} confirmText={n(t.walls.openNowConfirm)}><PartyPopper /> {t.walls.openNow}</ActionButton>
            )}
            <ActionButton action={updateWallAction.bind(null, wall.id, { is_open: !wall.is_open })}>
              {wall.is_open ? <><Lock /> {t.walls.closeWall}</> : <><LockOpen /> {t.walls.reopen}</>}
            </ActionButton>
            {!wall.for_me && <ActionButton action={updateWallAction.bind(null, wall.id, { require_approval: !wall.require_approval })} variant={wall.require_approval ? "secondary" : "outline"}>
              <ShieldCheck /> {wall.require_approval ? t.walls.requireApprovalOn : t.walls.approval}
            </ActionButton>}
            <ActionButton action={deleteWallAction.bind(null, wall.id)} confirmText={t.walls.removeConfirm} variant="ghost" className="text-destructive"><Trash2 /> {t.walls.remove}</ActionButton>
          </div>
        </section>

        <section className="grid content-start gap-3 lg:order-1">
          {opened && !wall.for_me && (
            <p className={cn("rounded-xl p-3 text-sm", wall.seen_at ? "bg-primary/5 text-foreground" : "bg-muted text-muted-foreground")}>
              {wall.seen_at ? `🎉 ${n(t.walls.seenAt)} ${formatDateTime(wall.seen_at, locale, profile.timezone)}` : `⏳ ${n(t.walls.notSeen)}`}
            </p>
          )}
          {wall.thanks && (
            <figure className="rounded-xl border border-primary/30 bg-primary/5 p-4">
              <figcaption className="mb-1 text-sm font-bold text-primary">💌 {n(t.walls.replied)}</figcaption>
              <blockquote className="whitespace-pre-line leading-7">{wall.thanks}</blockquote>
            </figure>
          )}
          <h2 className="font-bold">{t.walls.wishes}</h2>
          {sealed && entries.length > 0 && <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">🙈 {t.walls.hiddenUntil}</p>}
          {entries.length === 0 && <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{t.walls.noWishes}</p>}
          <div className="columns-1 gap-3 sm:columns-2">
            {entries.map((e) => {
              const photo = !sealed && e.photo_path ? photos.get(e.photo_path) : undefined;
              const voice = !sealed && e.voice_path ? photos.get(e.voice_path) : undefined;
              return (
                <article key={e.id} className={cn("mb-3 grid break-inside-avoid gap-2 rounded-xl border bg-card p-3", !e.approved && "border-dashed opacity-70")}>
                  {photo && <img src={photo} alt="" className="max-h-56 w-full rounded-lg object-cover" />}
                  <div className="flex items-start gap-2">
                    {e.sticker && <img src={stickerSrc(e.sticker)} alt="" className="size-10 shrink-0" />}
                    <p className={cn("flex-1 whitespace-pre-line text-sm leading-7", sealed && "select-none blur-sm")} aria-hidden={sealed}>{sealed ? "••••• •••• ••••••• •••• •••••" : e.message}</p>
                  </div>
                  {voice && <audio src={voice} controls preload="none" className="h-10 w-full" />}
                  {e.reply && <p className="rounded-lg bg-muted px-3 py-2 text-sm"><span className="font-semibold text-primary">↩ {wall.honoree}: </span>{e.reply}</p>}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{e.author}</span>
                    {sealed && e.voice_path && <span title={t.walls.voice}>🎤</span>}
                    {e.loved && <span title={n(t.walls.lovedBy)}>❤️</span>}
                    {!e.approved && <Badge variant="outline">{wall.require_approval ? t.walls.waitingBadge : t.walls.hiddenBadge}</Badge>}
                    <span className="ms-auto flex gap-1">
                      {e.approved
                        ? <ActionButton size="xs" variant="ghost" action={approveWishAction.bind(null, e.id, false)}><EyeOff /> {t.walls.hide}</ActionButton>
                        : <ActionButton size="xs" variant="secondary" action={approveWishAction.bind(null, e.id, true)}><Check /> {t.walls.approve}</ActionButton>}
                      <ActionButton size="xs" variant="ghost" action={deleteWishAction.bind(null, e.id)} confirmText={t.walls.removeWishConfirm} className="text-destructive"><Trash2 /><span className="sr-only">{t.common.delete}</span></ActionButton>
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
