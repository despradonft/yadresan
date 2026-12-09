import { CalendarHeart, Clock, Gift, ImageIcon, MessageCircle, PartyPopper, Send, Upload, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { contactsFor, gregorianToJalali, localDate, nativeYearOf, occasionsAhead, pickTemplate, renderTemplate, upcoming, whatsappLink, zonedTimeToUtc } from "@/core/index.ts";
import { ContactAvatar } from "@/components/birthday/contact-avatar";
import { Countdown } from "@/components/birthday/countdown";
import { MonthCalendar } from "@/components/birthday/month-calendar";
import { OccasionShare } from "@/components/birthday/occasion-share";
import { PageHeader } from "@/components/layout/app-nav";
import { NotifyNudge } from "@/components/pwa/notify-nudge";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/link-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { daysLabel, eventLabel, formatDate, formatDateTime, num } from "@/lib/format";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";
import { requireUser } from "@/lib/supabase/server";
import { eventDate, listContacts, listEvents, toBirthDate } from "@/services/contacts.service";
import { listTemplates, signedAvatarUrls } from "@/services/content.service";
import { getProfile } from "@/services/settings.service";
import { activeWalls } from "@/services/wishes.service";

export const generateMetadata = pageTitle((t) => t.nav.dashboard);

export default async function DashboardPage() {
  const { supabase } = await requireUser();
  const { t, locale } = await getDict();
  const [profile, contacts, pending, events, walls] = await Promise.all([
    getProfile(supabase),
    listContacts(supabase),
    supabase.from("scheduled_jobs").select("id", { count: "exact", head: true }).in("status", ["pending"]),
    listEvents(supabase),
    activeWalls(supabase),
  ]);

  const today = localDate(new Date(), profile.timezone);
  const list = upcoming(contacts.map((c) => ({ ...c, birth: toBirthDate(c) })), today);
  const cal = profile.default_calendar;
  const native = cal === "jalali" ? gregorianToJalali(today) : today;
  const sameMonth = (d: typeof today) => {
    const n = cal === "jalali" ? gregorianToJalali(d) : d;
    return n.y === native.y && n.m === native.m;
  };
  const stats = [
    { label: t.dashboard.total, value: contacts.length, icon: Users, href: "/contacts" },
    { label: t.dashboard.thisMonth, value: list.filter((x) => sameMonth(x.next.date)).length, icon: CalendarHeart, href: "/calendar" },
    { label: t.dashboard.next30, value: list.filter((x) => x.next.daysUntil <= 30).length, icon: Clock, href: "/calendar" },
    { label: t.dashboard.pending, value: pending.count ?? 0, icon: Send, href: "/jobs" },
  ];
  const nearest = list[0];
  const byId = new Map(contacts.map((c) => [c.id, c]));
  // Calendar occasions and the user's own anniversaries/custom dates, merged by date.
  const withBirth = contacts.map((c) => ({ ...c, birth: toBirthDate(c) }));
  const occasions = [
    // relation/occupation days name the contacts they are about; job days nobody has are left out
    ...occasionsAhead(today, 60).map(({ date, daysUntil, occasion: o }) => ({ date, daysUntil, o, who: contactsFor(o, withBirth, date) }))
      .filter((x) => !x.o.personal || x.who.length > 0)
      .map(({ date, daysUntil, o, who }) => ({
        key: o.key + date.y, emoji: o.emoji, title: locale === "fa" ? o.fa : o.en, date, daysUntil,
        lunar: o.kind === "lunar",
        share: who.length === 1
          ? (locale === "fa" ? `${who[0].nickname || who[0].full_name} عزیز، ${o.greetingFa}` : `Dear ${who[0].nickname || who[0].full_name}, ${o.greetingEn}`)
          : locale === "fa" ? o.greetingFa : o.greetingEn,
        href: who.length === 1 ? `/contacts/${who[0].id}` : null as string | null, years: null as number | null,
        who: who.map((c) => c.nickname || c.full_name),
      })),
    ...upcoming(events.filter((e) => !e.contact_id || byId.has(e.contact_id)).map((e) => ({ ...e, birth: eventDate(e) })), today)
      // a one-off date (an expiry) only in its own year
      .filter((x) => x.next.daysUntil <= 60 && (!x.item.once || nativeYearOf(x.item.calendar, x.next.date) === x.item.year))
      .map(({ item: e, next }) => {
        const [emoji, ...rest] = eventLabel(e, locale, e.contact_id && byId.get(e.contact_id)!.full_name).split(" ");
        return {
          key: e.id, emoji, title: rest.join(" "),
          date: next.date, daysUntil: next.daysUntil, lunar: false, share: null, href: e.contact_id ? `/contacts/${e.contact_id}` : "/calendar#dates",
          years: e.once ? null : next.age, who: [] as string[],
        };
      }),
  ].sort((a, b) => a.daysUntil - b.daysUntil).slice(0, 6);
  // Several people can share the nearest birthday; all of them are the hero.
  const heroes = nearest ? list.filter((x) => x.next.daysUntil === nearest.next.daysUntil) : [];
  // Quick WhatsApp greeting for a birthday today or tomorrow.
  const waLinks = new Map<string, string>();
  if (nearest && nearest.next.daysUntil <= 1 && heroes.some((x) => x.item.phone)) {
    const templates = await listTemplates(supabase);
    for (const { item: c, next } of heroes) {
      if (!c.phone) continue;
      const body = pickTemplate(templates, {
        locale, tone: c.preferred_tone ?? "friendly", relation: c.relation, hasAge: next.age != null,
      })?.body ?? (locale === "fa" ? "{name} عزیز، تولدت مبارک! 🎉" : "Happy birthday, {name}! 🎉");
      waLinks.set(c.id, whatsappLink(c.phone, renderTemplate(body, { name: c.full_name, nickname: c.nickname, age: next.age, sender: profile.display_name }, locale)));
    }
  }
  const party = nearest?.next.daysUntil === 0;
  const avatars = await signedAvatarUrls(supabase, list.slice(0, 12).map((x) => x.item.avatar_path).filter((p): p is string => !!p));

  return (
    <>
      <PageHeader
        title={profile.display_name ? `${t.dashboard.hello} ${profile.display_name}` : t.dashboard.title}
        subtitle={`${new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-GB", { weekday: "long", timeZone: profile.timezone }).format(new Date())}${locale === "fa" ? "، " : ", "}${formatDate(today, cal, locale)}`}
      >
        <LinkButton href="/contacts/new" className="hidden md:inline-flex"><UserPlus /> {t.contacts.new}</LinkButton>
      </PageHeader>

      <NotifyNudge />

      {/* One quiet strip instead of four tiles, so the next birthday stays the first thing on screen. */}
      <div className="mb-6 grid grid-cols-4 divide-x overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_oklch(0_0_0/0.04)] rtl:divide-x-reverse">
        {stats.map(({ label, value, icon: Icon, href }) => (
          <Link key={label} href={href} className="grid content-start gap-1 px-3 py-3 transition-colors hover:bg-muted">
            <span className="tabular text-xl font-extrabold leading-tight">{num(value, locale)}</span>
            <span className="flex items-center gap-1 text-[11px] leading-tight text-muted-foreground"><Icon className="hidden size-3 shrink-0 sm:block" />{label}</span>
          </Link>
        ))}
      </div>

      {!nearest ? (
        <Card>
          <CardContent className="py-10 text-center">
            <img src="/illustrations/party-popper.svg" alt="" className="mx-auto mb-4 size-20" />
            <p className="mb-1 font-bold">{t.dashboard.noContacts}</p>
            <p className="mx-auto mb-5 max-w-sm text-sm text-muted-foreground">{t.dashboard.noContactsLead}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <LinkButton href="/contacts/import"><Upload /> {t.dashboard.importPhone}</LinkButton>
              <LinkButton variant="outline" href="/contacts/new"><UserPlus /> {t.dashboard.addFirst}</LinkButton>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* Mobile: upcoming birthdays as a swipeable row of faces; desktop keeps the detailed list below. */}
          <section className="-mx-4 min-w-0 md:hidden" aria-label={t.dashboard.upcoming}>
            <div className="mb-2 flex items-center justify-between px-4">
              <h2 className="text-sm font-bold">{t.dashboard.upcoming}</h2>
              <Link href="/contacts" className="text-xs font-medium text-primary">{t.dashboard.seeAll}</Link>
            </div>
            <ul className="flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              {list.slice(heroes.length, heroes.length + 12).map(({ item, next }) => (
                <li key={item.id} className="snap-start">
                  <Link href={`/contacts/${item.id}`} className="grid w-[4.5rem] justify-items-center gap-1 text-center">
                    <ContactAvatar
                      name={item.full_name} url={item.avatar_path ? avatars.get(item.avatar_path) : null} gender={item.gender} age={next.age} seed={item.id}
                      className={cn("size-16 ring-2 ring-offset-2 ring-offset-background", next.daysUntil <= 7 ? "ring-primary" : "ring-border")}
                    />
                    <span className="w-full truncate text-xs font-medium">{item.nickname || item.full_name}</span>
                    <span className={cn("tabular text-[11px]", next.daysUntil <= 7 ? "font-bold text-primary" : "text-muted-foreground")}>{daysLabel(next.daysUntil, locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <div className="grid gap-6 max-md:order-first lg:col-span-3">
            {/* Birthday today: a brand-colored header band with the cake; otherwise a plain countdown card. */}
            <Card className={cn(party && "pt-0")}>
              {party ? (
                <div className="flex items-center justify-between gap-4 bg-primary px-(--card-spacing) py-4 text-primary-foreground">
                  <div className="grid gap-1">
                    <span className="flex items-center gap-1.5 text-xs font-medium opacity-85"><Gift className="size-3.5" /> {t.dashboard.nextUp}</span>
                    <p className="text-xl font-extrabold leading-snug">{heroes.length > 1 ? t.dashboard.sameDayToday.replace("{n}", num(heroes.length, locale)) : t.dashboard.isToday}</p>
                  </div>
                  <img src="/illustrations/birthday-cake.svg" alt="" className="size-14 shrink-0" />
                </div>
              ) : (
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <Gift className="size-4 text-primary" /> {t.dashboard.nextUp}
                  </CardTitle>
                </CardHeader>
              )}
              <CardContent className="grid gap-4">
                {!party && (
                  <>
                    {heroes.length > 1 && <p className="text-sm font-medium text-primary">{t.dashboard.sameDay.replace("{n}", num(heroes.length, locale))}</p>}
                    <Countdown target={zonedTimeToUtc(nearest.next.date, "00:00", profile.timezone).toISOString()} />
                  </>
                )}
                <ul className="grid divide-y">
                  {heroes.map(({ item: c, next }) => {
                    const wa = waLinks.get(c.id);
                    return (
                      <li key={c.id} className="grid gap-3 py-4 first:pt-0 last:pb-0">
                        <div className="flex items-center gap-4">
                          <ContactAvatar
                            name={c.full_name} url={c.avatar_path ? avatars.get(c.avatar_path) : null}
                            gender={c.gender} age={next.age} seed={c.id}
                            className={cn(heroes.length > 1 ? "size-12" : "size-16", "ring-1 ring-border")}
                          />
                          <div className="min-w-0">
                            <Link href={`/contacts/${c.id}`} className={`font-extrabold hover:underline ${heroes.length > 1 ? "text-lg" : "text-2xl"}`}>{c.full_name}</Link>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                              <span>{formatDate(next.date, cal, locale)}</span>
                              {next.age != null && <Badge className={cn("tabular", party && "bg-celebrate font-bold text-celebrate-foreground")}>{num(next.age, locale)} {t.dashboard.turns}</Badge>}
                              <span>· {t.relations[c.relation]}</span>
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:flex">
                          {wa && (
                            <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-medium text-white hover:bg-emerald-800">
                              <MessageCircle className="size-4" /> {t.dashboard.greetWhatsapp}
                            </a>
                          )}
                          <LinkButton href={`/cards?contact=${c.id}`} variant="outline" className="h-10 px-4"><ImageIcon /> {t.dashboard.makeCard}</LinkButton>
                          {(() => {
                            // a wall already running for this birthday: open it instead of starting a second one
                            const wall = walls.find((w) => w.contact_id === c.id && !w.for_me && w.occasion === "birthday");
                            return wall
                              ? <LinkButton href={`/walls/${wall.id}`} variant="outline" className="h-10 px-4"><PartyPopper /> {t.walls.openWall.replace("{n}", num(wall.count + wall.pending, locale))}</LinkButton>
                              : <LinkButton href={`/walls?contact=${c.id}`} variant="outline" className="h-10 px-4"><PartyPopper /> {t.walls.startFor}</LinkButton>;
                          })()}
                        </div>
                        {c.gift_ideas && (
                          <p className="flex gap-2 text-sm text-muted-foreground"><Gift className="mt-0.5 size-4 shrink-0" /><span><span className="font-medium text-foreground">{t.contacts.giftIdeas}:</span> {c.gift_ideas}</span></p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>

            <Card className="hidden md:flex">
              <CardHeader><CardTitle>{t.dashboard.upcoming}</CardTitle></CardHeader>
              <CardContent className="grid divide-y">
                {list.slice(heroes.length, heroes.length + 8).map(({ item, next }) => (
                  <Link
                    key={item.id}
                    href={`/contacts/${item.id}`}
                    className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/60"
                  >
                    <ContactAvatar name={item.full_name} url={item.avatar_path ? avatars.get(item.avatar_path) : null} gender={item.gender} age={next.age} seed={item.id} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{item.full_name}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {formatDate(next.date, cal, locale)}
                        {next.age != null && ` · ${num(next.age, locale)} ${t.dashboard.turns}`}
                        {` · ${t.relations[item.relation]}`}
                      </div>
                    </div>
                    <span
                      className={`tabular shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                        next.daysUntil === 0 ? "bg-primary text-primary-foreground"
                          : next.daysUntil <= 7 ? "bg-primary/15 text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {next.daysUntil === 0 ? daysLabel(0, locale) : daysLabel(next.daysUntil, locale)}
                    </span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="grid content-start gap-6 lg:col-span-2">
          {walls.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Link href="/walls" className="hover:underline">{t.walls.title}</Link></CardTitle>
              </CardHeader>
              <CardContent className="grid gap-1">
                {walls.map((w) => (
                  <Link key={w.id} href={`/walls/${w.id}`} className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-muted">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-lg" aria-hidden>{w.opened ? "🎉" : "💌"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{w.honoree}</span>
                      <span className="block truncate text-xs text-muted-foreground">{w.opened ? t.walls.opened : `${t.walls.opensAt} ${formatDateTime(w.reveal_at, locale, profile.timezone)}`}</span>
                    </span>
                    <span className="grid justify-items-end text-xs text-muted-foreground">
                      <span className="tabular text-base font-bold text-foreground">{num(w.count, locale)}</span>
                      {w.pending > 0 && <span className="text-primary">{t.walls.pendingCount.replace("{n}", num(w.pending, locale))}</span>}
                    </span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>
                <Link href="/calendar" className="hover:underline">
                  {(cal === "jalali" ? t.jalaliMonths : t.gregorianMonths)[native.m - 1]} {num(native.y, locale)}
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <MonthCalendar calendar={cal} year={native.y} month={native.m} contacts={contacts} events={events} locale={locale} today={today} compact />
            </CardContent>
          </Card>

          {occasions.length > 0 && (
            <Card>
              <CardHeader><CardTitle>{t.dashboard.occasions}</CardTitle></CardHeader>
              <CardContent className="grid gap-1">
                {occasions.map((o) => {
                  const body = (
                    <>
                      <div className={cn("grid size-10 shrink-0 place-items-center rounded-xl text-xl", o.daysUntil === 0 ? "bg-card" : "bg-muted")}>{o.emoji}</div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{o.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatDate(o.date, cal, locale)} · {daysLabel(o.daysUntil, locale)}
                          {o.years != null && o.years > 0 && ` · ${num(o.years, locale)} ${t.contacts.years}`}
                          {o.lunar && <span title={t.dashboard.lunarNote}> *</span>}
                        </div>
                        {o.who.length > 0 && <div className="mt-0.5 truncate text-xs font-medium text-primary">{o.who.join(locale === "fa" ? "، " : ", ")}</div>}
                      </div>
                    </>
                  );
                  return o.href && !o.share ? (
                    <Link key={o.key} href={o.href} className="flex items-center gap-3 rounded-xl p-2 hover:bg-muted/50">{body}</Link>
                  ) : (
                    <div key={o.key} className={cn("flex items-center gap-3 rounded-xl p-2 hover:bg-muted/50", o.daysUntil === 0 && "bg-accent hover:bg-accent")}>
                      {body}
                      {o.share && <OccasionShare text={o.share} />}
                    </div>
                  );
                })}
                {occasions.some((x) => x.lunar) && (
                  <p className="px-2 pt-1 text-[11px] text-muted-foreground">* {t.dashboard.lunarNote}</p>
                )}
              </CardContent>
            </Card>
          )}
          </div>
        </div>
      )}
    </>
  );
}
