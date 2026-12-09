import { CalendarDays, ChevronLeft, ChevronRight, Gift, ImageIcon } from "lucide-react";
import Link from "next/link";
import { gregorianToJalali, jalaliToGregorian, localDate, planJobs, toISODate } from "@/core/index.ts";
import { ContactAvatar } from "@/components/birthday/contact-avatar";
import { DaySelect } from "@/components/birthday/day-select";
import { ScrollToActive } from "@/components/birthday/scroll-to-active";
import { ageOn, birthdaysByDate, MonthCalendar, monthDays, occasionsByDate } from "@/components/birthday/month-calendar";
import { PageHeader } from "@/components/layout/app-nav";
import { LinkButton } from "@/components/link-button";
import { Card, CardContent } from "@/components/ui/card";
import { daysLabel, formatDate, formatDateTime, num } from "@/lib/format";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { signedAvatarUrls } from "@/services/content.service";
import { eventDate, listContacts, listEvents } from "@/services/contacts.service";
import { EventsEditor } from "@/components/contacts/events-editor";
import { getProfile, listReminderRules } from "@/services/settings.service";
import type { CalendarType, Contact } from "@/types/domain";

export const generateMetadata = pageTitle((t) => t.nav.calendar);

// One flat color per season for the month header band (Jalali month order; Gregorian is shifted to match).
const SEASON_COLORS = ["oklch(0.52 0.12 145)", "oklch(0.52 0.12 70)", "oklch(0.52 0.14 45)", "oklch(0.5 0.12 250)"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const { t, locale } = await getDict();
  const [profile, contacts, events, defaultRules] = await Promise.all([getProfile(supabase), listContacts(supabase), listEvents(supabase), listReminderRules(supabase, null)]);
  const myDates = events.filter((e) => !e.contact_id);
  // The planner the server runs, over a year: each personal date's first reminder (early warning included).
  const nextReminder: Record<string, string> = {};
  for (const j of planJobs({
    now: new Date(), timezone: profile.timezone, contacts: [], rules: defaultRules, horizonHours: 366 * 24, graceMinutes: 0,
    events: myDates.map((e) => ({ id: e.id, contact_id: null, date: eventDate(e), once: e.once })),
  }).sort((a, b) => a.run_at.getTime() - b.run_at.getTime())) {
    if (j.event_id && !nextReminder[j.event_id]) nextReminder[j.event_id] = formatDateTime(j.run_at.toISOString(), locale, profile.timezone);
  }

  const cal: CalendarType = sp.cal === "gregorian" || sp.cal === "jalali" ? sp.cal : profile.default_calendar;
  const today = localDate(new Date(), profile.timezone);
  const now = cal === "jalali" ? gregorianToJalali(today) : today;
  const y = Number(sp.y) || now.y;
  const m = Math.min(12, Math.max(1, Number(sp.m) || now.m));
  const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  const href = (p: { y: number; m: number }, c = cal) => `/calendar?cal=${c}&y=${p.y}&m=${p.m}`;

  const days = monthDays(cal, y, m);
  const isos = days.map(toISODate);
  const byDate = birthdaysByDate(contacts, days);
  const occ = occasionsByDate(days, contacts, events, locale);
  const todayIso = toISODate(today);
  const selected = sp.d && isos.includes(sp.d) ? sp.d : isos.includes(todayIso) ? todayIso : undefined;
  // Several people can share a day, so the month list is grouped by day.
  const groups = days.map((d) => ({ d, iso: toISODate(d), people: byDate.get(toISODate(d)) ?? [] })).filter((g) => g.people.length);
  const avatars = await signedAvatarUrls(supabase, [...new Set(groups.flatMap((g) => g.people.map((c) => c.avatar_path)).filter((p): p is string => !!p))]);
  const [Prev, Next] = locale === "fa" ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight];
  const season = Math.floor(((cal === "jalali" ? m : (m + 8) % 12 + 1) - 1) / 3);
  // Birthdays per month of the shown year, for the month strip.
  const perMonth = Array.from({ length: 12 }, (_, i) => {
    const md = monthDays(cal, y, i + 1);
    const map = birthdaysByDate(contacts, md);
    return md.reduce((n, d) => n + (map.get(toISODate(d))?.length ?? 0), 0);
  });
  // The same month in the other calendar, e.g. "نوامبر – دسامبر ۲۰۲۶" under آذر.
  const ends = [days[0], days[days.length - 1]].map((g) => (cal === "jalali" ? g : gregorianToJalali(g)));
  const otherNames = cal === "jalali" ? t.gregorianMonths : t.jalaliMonths;
  const otherRange = ends[0].y === ends[1].y
    ? `${otherNames[ends[0].m - 1]} – ${otherNames[ends[1].m - 1]} ${num(ends[1].y, locale)}`
    : `${otherNames[ends[0].m - 1]} ${num(ends[0].y, locale)} – ${otherNames[ends[1].m - 1]} ${num(ends[1].y, locale)}`;

  const person = (c: Contact, d: (typeof days)[number]) => {
    const age = ageOn(c, d);
    return (
      <Link key={c.id} href={`/contacts/${c.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/60">
        <ContactAvatar name={c.full_name} url={c.avatar_path ? avatars.get(c.avatar_path) : null} gender={c.gender} age={age} seed={c.id} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{c.full_name}</div>
          <div className="truncate text-xs text-muted-foreground">
            {age != null && `${num(age, locale)} ${t.dashboard.turns} · `}{t.relations[c.relation]}
          </div>
        </div>
      </Link>
    );
  };

  const dayPanel = (d: (typeof days)[number], iso: string) => {
    const people = byDate.get(iso) ?? [];
    const dayOcc = occ.get(iso) ?? [];
    return (
      <>
        {/* A tear-off calendar page for the selected day. */}
        <div className="py-1.5 text-center text-sm font-semibold text-white" style={{ background: SEASON_COLORS[season] }}>
          {t.weekdaysLong[(new Date(Date.UTC(d.y, d.m - 1, d.d)).getUTCDay() + 1) % 7]}
        </div>
        <div className="grid justify-items-center gap-0.5 border-b border-dashed py-4">
          <span className="tabular text-6xl font-black leading-none">{num(isos.indexOf(iso) + 1, locale)}</span>
          <span className="text-base font-bold">{(cal === "jalali" ? t.jalaliMonths : t.gregorianMonths)[m - 1]} {num(y, locale)}</span>
          <span className="tabular text-xs text-muted-foreground">{formatDate(d, cal === "jalali" ? "gregorian" : "jalali", locale)}</span>
        </div>
        <CardContent className="grid gap-3 py-4">
          {dayOcc.map((o) => <p key={o} className="rounded-lg bg-muted px-3 py-2 text-sm">{o}</p>)}
          {people.length > 0 && (
            <div className="grid">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary">
                <Gift className="size-3.5" />{num(people.length, locale)} {t.calendarPage.birthdays}
              </p>
              {people.map((c) => (
                <div key={c.id} className="flex items-center gap-1">
                  <div className="min-w-0 flex-1">{person(c, d)}</div>
                  <LinkButton href={`/cards?contact=${c.id}`} variant="ghost" size="icon" aria-label={t.dashboard.makeCard} title={t.dashboard.makeCard}><ImageIcon /></LinkButton>
                </div>
              ))}
            </div>
          )}
          {!dayOcc.length && !people.length && <p className="text-center text-sm text-muted-foreground">{t.calendarPage.dayEmpty}</p>}
        </CardContent>
      </>
    );
  };

  return (
    <>
      <PageHeader title={t.nav.calendar} />
      <DaySelect className="group/cal grid gap-6 2xl:grid-cols-[1fr_22rem]">
        <Card className="gap-0 border-t-4 py-0" style={{ borderTopColor: SEASON_COLORS[season] }}>
          <CardContent className="grid gap-4 py-4">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <div className="text-sm font-semibold" style={{ color: SEASON_COLORS[season] }}>{t.calendarPage.seasons[season]}</div>
                <h2 className="text-3xl font-black leading-tight">
                  {(cal === "jalali" ? t.jalaliMonths : t.gregorianMonths)[m - 1]} <span className="tabular font-medium text-muted-foreground">{num(y, locale)}</span>
                </h2>
                <div className="tabular text-sm text-muted-foreground">{otherRange}</div>
              </div>
              <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
                <div className="inline-flex rounded-lg border bg-muted/50 p-0.5">
                  {(["jalali", "gregorian"] as const).map((c) => (
                    <Link
                      key={c} href={href(c === "jalali" ? gregorianToJalali(today) : today, c)} data-month
                      className={`rounded-md px-3 py-1 text-sm transition-colors ${c === cal ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      {t.calendars[c]}
                    </Link>
                  ))}
                </div>
                <div className="inline-flex items-stretch overflow-hidden rounded-lg border bg-card">
                  <Link href={href(prev)} data-month data-prefetch data-nav="prev" aria-label={t.calendarPage.prevMonth} className="grid w-9 place-items-center hover:bg-muted"><Prev className="size-4" /></Link>
                  <Link href={href(now)} data-month className="border-x px-3 py-1.5 text-sm font-medium hover:bg-muted">{t.calendarPage.today}</Link>
                  <Link href={href(next)} data-month data-prefetch data-nav="next" aria-label={t.calendarPage.nextMonth} className="grid w-9 place-items-center hover:bg-muted"><Next className="size-4" /></Link>
                </div>
              </div>
            </div>
            <ScrollToActive aria-label={t.calendarPage.months} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
              {perMonth.map((n, i) => (
                <Link
                  key={i} href={href({ y, m: i + 1 })} data-month data-active={i + 1 === m || undefined}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${
                    i + 1 === m ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground/80 hover:border-primary/40"
                  }`}
                >
                  {(cal === "jalali" ? t.jalaliMonths : t.gregorianMonths)[i]}
                  {n > 0 && <span className={`tabular rounded-full px-1.5 text-[11px] font-bold ${i + 1 === m ? "bg-primary-foreground/20" : "bg-primary/10 text-primary"}`}>{num(n, locale)}</span>}
                </Link>
              ))}
            </ScrollToActive>
            {/* While a month loads: a sliding bar and a faded grid, so the click registers at once. */}
            <div aria-hidden className="h-0.5 overflow-hidden rounded-full bg-transparent group-data-pending/cal:bg-muted">
              <div className="hidden h-full w-1/3 animate-[cal-load_1s_ease-in-out_infinite] rounded-full bg-primary group-data-pending/cal:block" />
            </div>
            <div data-swipe className="touch-pan-y transition-opacity duration-150 group-data-pending/cal:pointer-events-none group-data-pending/cal:opacity-50">
            <MonthCalendar
              calendar={cal} year={y} month={m} contacts={contacts} events={events} locale={locale} today={today}
              hrefFor={(iso) => `${href({ y, m })}&d=${iso}#day`} selected={selected}
            />
            </div>
          </CardContent>
        </Card>

        <div className="grid content-start gap-6 transition-opacity duration-150 group-data-pending/cal:opacity-50 md:grid-cols-2 2xl:grid-cols-1">
          {/* Anchor sits above the card so a tapped day scrolls the card out from under the sticky mobile header. */}
          <Card className="relative gap-0 overflow-visible py-0">
            <span id="day" aria-hidden className="absolute -top-20 lg:-top-6" />
            <div className="overflow-hidden rounded-xl">
            {/* Every day's page is rendered; DaySelect shows the tapped one without a reload. */}
            {days.map((d, i) => <div key={isos[i]} data-panel={isos[i]} hidden={isos[i] !== selected}>{dayPanel(d, isos[i])}</div>)}
            <div data-panel="none" hidden={!!selected}>
              <CardContent className="py-6"><p className="text-center text-sm text-muted-foreground"><CalendarDays className="mx-auto mb-2 size-6" />{t.calendarPage.pickDay}</p></CardContent>
            </div>
            </div>
          </Card>

          <Card>
            <CardContent className="grid gap-1">
              <h3 className="mb-1 font-bold">{t.calendarPage.monthList}</h3>
              {groups.length === 0 && <p className="text-sm text-muted-foreground">{t.calendarPage.monthEmpty}</p>}
              <ol className="grid divide-y">
                {groups.map((g) => (
                  <li key={g.iso} className={`grid grid-cols-[3rem_1fr_auto] items-start gap-2 py-2 ${g.iso < todayIso ? "opacity-60" : ""}`}>
                    <Link href={`${href({ y, m })}&d=${g.iso}#day`} data-day={g.iso} className={`mt-1.5 grid place-items-center rounded-lg py-1 leading-none ${g.iso === todayIso ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                      <span className="tabular text-lg font-bold">{num(isos.indexOf(g.iso) + 1, locale)}</span>
                    </Link>
                    <div className="grid min-w-0">{g.people.map((c) => person(c, g.d))}</div>
                    {g.iso >= todayIso && (
                      <span className={`mt-3.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${g.iso === todayIso ? "bg-primary text-primary-foreground" : "bg-accent text-accent-foreground"}`}>
                        {daysLabel(Math.round((Date.parse(g.iso) - Date.parse(todayIso)) / 864e5), locale)}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </DaySelect>

      <Card id="dates" className="mt-6 scroll-mt-24">
        <CardContent className="grid gap-3">
          <div>
            <h2 className="font-bold">{t.contacts.myDates}</h2>
            <p className="text-sm text-muted-foreground">{t.contacts.myDatesHint}</p>
          </div>
          <EventsEditor
            events={myDates} contactId={null} nextReminder={nextReminder} defaultCalendar={profile.default_calendar}
            past={myDates.filter((e) => {
              if (!e.once || e.year == null) return false;
              const ymd = { y: e.year, m: e.month, d: e.day };
              return toISODate(e.calendar === "jalali" ? jalaliToGregorian(ymd) : ymd) < todayIso;
            }).map((e) => e.id)}
          />
        </CardContent>
      </Card>
    </>
  );
}
