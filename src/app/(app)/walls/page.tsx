import { ChevronLeft, PartyPopper } from "lucide-react";
import Link from "next/link";
import { localDate, nextBirthday } from "@/core/index.ts";
import { PageHeader } from "@/components/layout/app-nav";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { daysLabel, formatDateTime, num } from "@/lib/format";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { listContacts, toBirthDate } from "@/services/contacts.service";
import { cardBackgroundUrl, listCardTemplates } from "@/services/content.service";
import { getProfile } from "@/services/settings.service";
import { isActive, isRevealed, listWalls } from "@/services/wishes.service";
import { WallForm } from "./wall-form";

export const generateMetadata = pageTitle((t) => t.nav.walls);

export default async function WallsPage({ searchParams }: { searchParams: Promise<{ contact?: string }> }) {
  const { contact } = await searchParams;
  const { supabase } = await requireUser();
  const { t, locale } = await getDict();
  const [profile, walls, contacts, cards, { data: rows }] = await Promise.all([
    getProfile(supabase), listWalls(supabase), listContacts(supabase), listCardTemplates(supabase),
    supabase.from("wish_entries").select("wall_id, approved"),
  ]);
  const today = localDate(new Date(), profile.timezone);
  const people = contacts
    .map((c) => ({ c, days: nextBirthday(toBirthDate(c), today).daysUntil }))
    .sort((a, b) => a.days - b.days);
  const tally = (id: string, approved: boolean) => ((rows ?? []) as { wall_id: string; approved: boolean }[]).filter((r) => r.wall_id === id && r.approved === approved).length;
  const card = (id: string | null) => cards.find((c) => c.id === id);

  return (
    <>
      <PageHeader title={t.walls.title} subtitle={t.walls.lead} />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section className="grid content-start gap-3">
          {walls.length === 0 && (
            <div className="grid place-items-center gap-2 rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              <PartyPopper className="size-8 text-primary" />
              {t.walls.empty}
            </div>
          )}
          {walls.map((w) => {
            const bg = card(w.card_template_id);
            const opened = isRevealed(w);
            const pending = tally(w.id, false);
            return (
              <Link key={w.id} href={`/walls/${w.id}`} className="group flex items-center gap-4 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/50">
                <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {bg && <img src={cardBackgroundUrl(supabase, bg.background_path)} alt="" className="size-full object-cover" />}
                </div>
                <div className="grid min-w-0 flex-1 gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-bold">{w.honoree}</span>
                    {w.for_me && <Badge variant="outline">{t.walls.forMeBadge}</Badge>}
                    {w.occasion !== "birthday" && <Badge variant="outline">{t.walls.occasions[w.occasion].label}</Badge>}
                    {!w.is_open ? <Badge variant="outline">{t.walls.closedBadge}</Badge> : opened ? <Badge>{t.walls.opened}{!w.for_me && w.seen_at ? ` · ${t.walls.seenBadge}` : ""}</Badge> : <Badge variant="secondary">{t.walls.opensAt} {formatDateTime(w.reveal_at, locale, profile.timezone)}</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {t.walls.count.replace("{n}", num(tally(w.id, true), locale))}
                    {pending > 0 && <span className="text-primary"> · {t.walls.pendingCount.replace("{n}", num(pending, locale))}</span>}
                  </p>
                </div>
                <ChevronLeft className="size-5 text-muted-foreground transition-transform group-hover:-translate-x-0.5 ltr:rotate-180" />
              </Link>
            );
          })}
        </section>

        <Card className="h-fit">
          <CardHeader><CardTitle>{t.walls.new}</CardTitle></CardHeader>
          <CardContent>
            <WallForm
              people={people.map(({ c, days }) => ({ id: c.id, label: `${c.nickname || c.full_name} · ${daysLabel(days, locale)}` }))}
              cards={cards.map((c) => ({ id: c.id, name: c.name }))}
              meName={profile.display_name || t.walls.me} calendar={profile.default_calendar} initialTarget={contact}
              existing={Object.fromEntries(walls.filter((w) => w.contact_id && !w.for_me && w.occasion === "birthday" && isActive(w)).map((w) => [w.contact_id!, w.id]))}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
