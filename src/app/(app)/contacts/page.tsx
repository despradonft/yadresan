import { Search, Upload, UserPlus } from "lucide-react";
import Link from "next/link";
import { gregorianToJalali, localDate, nextBirthday } from "@/core/index.ts";
import { ContactAvatar } from "@/components/birthday/contact-avatar";
import { PageHeader } from "@/components/layout/app-nav";
import { LinkButton } from "@/components/link-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { daysLabel, formatDate, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { relationGroup, type Relation } from "@/core/index.ts";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { listContacts, toBirthDate } from "@/services/contacts.service";
import { signedAvatarUrls } from "@/services/content.service";
import { getProfile } from "@/services/settings.service";

export const generateMetadata = pageTitle((t) => t.nav.contacts);

const FILTERS = ["all", "week", "month", "family", "friends", "work"] as const;
type Filter = (typeof FILTERS)[number];
const GROUP_OF: Partial<Record<Relation, Filter>> = { family: "family", partner: "family", close_friend: "friends", friend: "friends", colleague: "work" };

export default async function ContactsPage({ searchParams }: { searchParams: Promise<{ q?: string; archived?: string; f?: string }> }) {
  const { q, archived, f: rawF } = await searchParams;
  const f: Filter = (FILTERS as readonly string[]).includes(rawF ?? "") ? (rawF as Filter) : "all";
  const { supabase } = await requireUser();
  const { t, locale } = await getDict();
  const [profile, contacts] = await Promise.all([getProfile(supabase), listContacts(supabase, { search: q, includeArchived: archived === "1" })]);
  const today = localDate(new Date(), profile.timezone);
  const rows = contacts
    .map((c) => ({ c, next: nextBirthday(toBirthDate(c), today) }))
    .sort((a, b) => a.next.daysUntil - b.next.daysUntil)
    .filter(({ c, next }) => f === "all" || (f === "week" ? next.daysUntil <= 7 : f === "month" ? next.daysUntil <= 31 : GROUP_OF[relationGroup(c.relation)] === f));
  // Timeline: rows grouped by month, then by day, in the user's calendar and in upcoming order.
  const native = (d: (typeof rows)[number]["next"]["date"]) => (profile.default_calendar === "jalali" ? gregorianToJalali(d) : d);
  const monthNames = profile.default_calendar === "jalali" ? t.jalaliMonths : t.gregorianMonths;
  const thisYear = native(today).y;
  type Day = { key: string; d: number; weekday: string; daysUntil: number; items: typeof rows };
  const timeline: { key: string; name: string; year: number; count: number; days: Day[] }[] = [];
  for (const r of rows) {
    const n = native(r.next.date);
    const mKey = `${n.y}-${n.m}`;
    let m = timeline.at(-1);
    if (m?.key !== mKey) timeline.push((m = { key: mKey, name: monthNames[n.m - 1], year: n.y, count: 0, days: [] }));
    let d = m.days.at(-1);
    if (d?.key !== `${mKey}-${n.d}`) {
      const wd = t.weekdaysLong[(new Date(Date.UTC(r.next.date.y, r.next.date.m - 1, r.next.date.d)).getUTCDay() + 1) % 7];
      m.days.push((d = { key: `${mKey}-${n.d}`, d: n.d, weekday: wd, daysUntil: r.next.daysUntil, items: [] }));
    }
    d.items.push(r);
    m.count++;
  }
  const chipHref = (x: Filter) => `/contacts?${new URLSearchParams({ ...(q && { q }), ...(archived === "1" && { archived: "1" }), ...(x !== "all" && { f: x }) })}`;
  const avatars = await signedAvatarUrls(supabase, contacts.map((c) => c.avatar_path).filter((p): p is string => !!p));

  return (
    <>
      <PageHeader title={t.contacts.title}>
        <LinkButton variant="outline" href="/contacts/import"><Upload /> {t.contacts.import}</LinkButton>
        <LinkButton href="/contacts/new" className="hidden md:inline-flex"><UserPlus /> {t.contacts.new}</LinkButton>
      </PageHeader>

      <form className="mb-3 flex gap-2" role="search">
        {f !== "all" && <input type="hidden" name="f" value={f} />}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-2.5 top-2 size-4 text-muted-foreground" />
          <Input name="q" defaultValue={q} placeholder={t.common.search} className="ps-8" aria-label={t.common.search} />
        </div>
        <label className="inline-flex items-center gap-1.5 text-sm">
          <input type="checkbox" name="archived" value="1" defaultChecked={archived === "1"} className="accent-primary" /> {t.contacts.archived}
        </label>
      </form>

      <nav className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0" aria-label={t.contacts.filterLabel}>
        {FILTERS.map((x) => (
          <Link key={x} href={chipHref(x)} aria-current={f === x ? "page" : undefined}
            className={cn("h-9 shrink-0 rounded-full border px-4 text-sm leading-[2.1rem] font-medium transition-colors",
              f === x ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground")}>
            {t.contacts.filters[x]}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="grid justify-items-center gap-3 py-10 text-center text-muted-foreground">
            <img src="/illustrations/balloon.svg" alt="" className="size-16" />
            {contacts.length === 0 && f === "all" && !q ? t.dashboard.noContactsLead : t.contacts.empty}
            {contacts.length === 0 && f === "all" && !q && (
              <div className="flex flex-wrap justify-center gap-2">
                <LinkButton href="/contacts/import"><Upload /> {t.dashboard.importPhone}</LinkButton>
                <LinkButton variant="outline" href="/contacts/new"><UserPlus /> {t.dashboard.addFirst}</LinkButton>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <ol className="relative overflow-x-clip">
          {/* The spine: one line down the start (right in RTL) side that every date hangs from */}
          <span aria-hidden className="absolute inset-y-6 start-[1.6875rem] w-0.5 rounded-full bg-border" />
          {/* Today marks the top of the line */}
          <li className="relative mb-5 flex items-center gap-3">
            <span className="relative z-10 grid size-14 shrink-0 place-items-center rounded-2xl bg-foreground text-background">
              <span className="text-[10px] font-medium opacity-70">{t.calendarPage.today}</span>
            </span>
            <span className="text-sm font-bold">{formatDate(today, profile.default_calendar, locale)}</span>
          </li>
          {timeline.map((m) => (
            <li key={m.key} className="relative mb-2">
              {/* Month label on the line, sticky so you always know where you are */}
              <div className="sticky top-14 z-20 -mx-1 mb-3 flex items-center gap-3 bg-background/90 px-1 py-2 backdrop-blur md:top-0">
                <span className="relative z-10 grid h-7 w-14 shrink-0 place-items-center rounded-full border bg-card text-[10px] font-bold tabular">
                  {num(m.count, locale)} {t.calendarPage.birthdays}
                </span>
                <h2 className="text-base font-extrabold tracking-tight">
                  {m.name}
                  {m.year !== thisYear && <span className="ms-1.5 font-medium text-muted-foreground">{num(m.year, locale)}</span>}
                </h2>
              </div>
              <ol className="grid gap-4">
                {m.days.map((d) => {
                  const today0 = d.daysUntil === 0, soon = d.daysUntil <= 7;
                  return (
                    <li key={d.key} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-3">
                      {/* Date node on the line */}
                      <div className="relative size-14">
                        {/* This week's stretch of the line is drawn in the brand color */}
                        {soon && <span aria-hidden className="absolute -top-4 -bottom-4 start-[calc(50%-1px)] w-0.5 bg-primary" />}
                        {today0 && <span aria-hidden className="absolute inset-0 animate-ping rounded-2xl bg-primary/25 [animation-duration:2s] motion-reduce:hidden" />}
                        <div className={cn(
                          "relative grid size-14 place-items-center content-center rounded-2xl border-2 leading-none",
                          today0 ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/25"
                            : soon ? "border-primary bg-card text-primary" : "border-border bg-card",
                        )}>
                          <span className="tabular text-xl font-black">{num(d.d, locale)}</span>
                          <span className={cn("mt-1 text-[9px] font-medium", !today0 && "text-muted-foreground")}>{d.weekday}</span>
                        </div>
                      </div>
                      <div className="grid gap-2">
                        {d.items.map(({ c, next }) => (
                          <Link
                            key={c.id}
                            href={`/contacts/${c.id}`}
                            className={cn(
                              "group relative flex items-center gap-3 rounded-2xl border bg-card p-3 transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99]",
                              // little tick joining the card to its date on the line
                              "before:absolute before:-start-3 before:top-7 before:h-0.5 before:w-3 before:bg-border",
                              today0 && "border-primary/40 bg-primary/5",
                            )}
                          >
                            <ContactAvatar name={c.full_name} url={c.avatar_path ? avatars.get(c.avatar_path) : null} gender={c.gender} age={next.age} seed={c.id} className="size-12" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-bold">{c.full_name}</span>
                                {c.nickname && <span className="hidden truncate text-sm text-muted-foreground sm:inline">({c.nickname})</span>}
                                {c.is_archived && <Badge variant="outline" className="shrink-0">{t.contacts.archived}</Badge>}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                {next.age != null && (
                                  <span className={cn("rounded-full px-2 py-0.5 font-semibold", today0 ? "bg-celebrate text-celebrate-foreground" : "bg-muted text-foreground")}>
                                    {num(next.age, locale)} {t.dashboard.turns}
                                  </span>
                                )}
                                <span className="truncate">{t.relations[c.relation]}{c.occupation && ` · ${t.occupations[c.occupation]}`}</span>
                              </div>
                            </div>
                            <span className={cn(
                              "tabular shrink-0 rounded-full px-2.5 py-1 text-xs font-bold",
                              today0 ? "bg-primary text-primary-foreground" : soon ? "bg-primary/10 text-primary" : "text-muted-foreground",
                            )}>
                              {daysLabel(next.daysUntil, locale)}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
