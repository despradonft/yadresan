import {
  addDays, birthdayInNativeYear, contactsFor, gregorianMonthLength, jalaliMonthLength, jalaliToGregorian, gregorianToJalali, nativeYearOf, occasionsAhead, toISODate, type YMD,
} from "@/core/index.ts";
import Link from "next/link";
import { eventLabel, num } from "@/lib/format";
import { dictionaries } from "@/lib/i18n/dict";
import { cn } from "@/lib/utils";
import { ContactAvatar } from "./contact-avatar";
import { toBirthDate } from "@/services/contacts.service";
import type { CalendarType, Contact, ContactEvent, Locale } from "@/types/domain";

/** Gregorian dates of every day in a native-calendar month. */
export function monthDays(calendar: CalendarType, y: number, m: number): YMD[] {
  const len = calendar === "jalali" ? jalaliMonthLength(y, m) : gregorianMonthLength(y, m);
  const first = calendar === "jalali" ? jalaliToGregorian({ y, m, d: 1 }) : { y, m, d: 1 };
  return Array.from({ length: len }, (_, i) => addDays(first, i));
}

/** ISO date -> contacts whose birthday falls on it, for the given span of days. */
export function birthdaysByDate(contacts: Contact[], days: YMD[]) {
  const map = new Map<string, Contact[]>();
  for (const c of contacts) {
    const b = toBirthDate(c);
    const years = new Set(days.map((d) => nativeYearOf(b.calendar, d)));
    for (const ny of years) {
      const iso = toISODate(birthdayInNativeYear(b, ny));
      const list = map.get(iso) ?? [];
      if (!list.includes(c)) list.push(c);
      map.set(iso, list);
    }
  }
  return map;
}

/** A day of the previous or next month: number only, faded. */
function OutsideDay({ n }: { n: string }) {
  return (
    <div className="min-h-[4.25rem] bg-background p-1.5 sm:min-h-32 sm:p-3">
      <span className="tabular text-lg leading-none font-extrabold tracking-tight text-muted-foreground/25 sm:text-[1.75rem]">{n}</span>
    </div>
  );
}

/** Age the contact turns on a Gregorian day that is their birthday, or null without a birth year. */
export function ageOn(c: Contact, g: YMD): number | null {
  return c.birth_year == null ? null : nativeYearOf(c.birth_calendar, g) - c.birth_year;
}

/** Calendar occasions and personal dates (anniversary/custom) per ISO day, as "emoji title". */
export function occasionsByDate(days: YMD[], contacts: Contact[], events: ContactEvent[], locale: Locale) {
  const t = dictionaries[locale];
  const occ = new Map<string, string[]>();
  const withBirth = contacts.map((c) => ({ ...c, birth: { calendar: c.birth_calendar, year: c.birth_year, month: c.birth_month, day: c.birth_day } }));
  for (const x of occasionsAhead(days[0], days.length)) {
    const who = contactsFor(x.occasion, withBirth, x.date);
    if (x.occasion.personal && who.length === 0) continue; // job days nobody in the list has
    const iso = toISODate(x.date);
    const names = who.length ? ` · ${who.map((c) => c.nickname || c.full_name).join(locale === "fa" ? "، " : ", ")}` : "";
    occ.set(iso, [...(occ.get(iso) ?? []), `${x.occasion.emoji} ${locale === "fa" ? x.occasion.fa : x.occasion.en}${names}`]);
  }
  const byId = new Map(contacts.map((c) => [c.id, c]));
  for (const e of events) {
    const c = e.contact_id ? byId.get(e.contact_id) : null;
    if (e.contact_id && !c) continue; // an archived or deleted contact
    const label = eventLabel(e, locale, c && (c.nickname || c.full_name.split(" ")[0]));
    const b = { calendar: e.calendar, year: e.year, month: e.month, day: e.day };
    // a one-off date (an expiry) shows only in its own year
    const years = e.once && e.year != null ? [e.year] : new Set(days.map((d) => nativeYearOf(b.calendar, d)));
    for (const ny of years) {
      const iso = toISODate(birthdayInNativeYear(b, ny));
      occ.set(iso, [label, ...(occ.get(iso) ?? [])]);
    }
  }
  return occ;
}

/** Month grid. compact: avatars only (sidebar card). hrefFor makes each day a link (e.g. to select it). */
export function MonthCalendar({
  calendar, year, month, contacts, events = [], locale, today, compact = false, hrefFor, selected,
}: {
  calendar: CalendarType; year: number; month: number; contacts: Contact[]; events?: ContactEvent[]; locale: Locale; today: YMD;
  compact?: boolean; hrefFor?: (iso: string) => string; selected?: string;
}) {
  const t = dictionaries[locale];
  const days = monthDays(calendar, year, month);
  const byDate = birthdaysByDate(contacts, days);
  const occ = occasionsByDate(days, contacts, events, locale);
  // Persian users get Saturday-first weeks in both calendars; English Gregorian weeks start on Sunday.
  const satFirst = calendar === "jalali" || locale === "fa";
  const weekStart = satFirst ? 6 : 0;
  const lead = (new Date(Date.UTC(days[0].y, days[0].m - 1, days[0].d)).getUTCDay() - weekStart + 7) % 7;
  const trail = (7 - ((lead + days.length) % 7)) % 7;
  const labels = satFirst ? t.weekdays : [...t.weekdays.slice(1), t.weekdays[0]];
  // The weekend column is marked like a printed Persian calendar: Friday, the Iranian weekend.
  const weekend = satFirst ? 6 : 5;
  const todayIso = toISODate(today);
  const long = t.weekdaysLong;
  const longLabels = satFirst ? long : [...long.slice(1), long[0]];
  // The other calendar's day number, small in the corner, like a printed Iranian wall calendar.
  const nativeDay = (g: YMD) => (calendar === "jalali" ? gregorianToJalali(g).d : g.d);
  const otherDay = (g: YMD) => (calendar === "jalali" ? g.d : gregorianToJalali(g).d);

  if (compact) {
    return (
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {labels.map((l, i) => <div key={l} className={cn("pb-1 text-xs font-medium", i === weekend ? "text-primary" : "text-muted-foreground")}>{l}</div>)}
        {Array.from({ length: lead }, (_, i) => <div key={`l${i}`} />)}
        {days.map((g, i) => {
          const iso = toISODate(g);
          const people = byDate.get(iso) ?? [];
          const isToday = iso === todayIso;
          const title = [...people.map((p) => `🎂 ${p.full_name}`), ...(occ.get(iso) ?? [])].join("\n") || undefined;
          return (
            <Link key={iso} href={`/calendar?d=${iso}`} title={title} className="group flex flex-col items-center gap-0.5 py-0.5">
              <span className={cn(
                "tabular grid size-8 place-items-center rounded-full text-sm transition-colors group-hover:bg-muted",
                isToday ? "bg-primary font-bold text-primary-foreground group-hover:bg-primary" : people.length ? "bg-primary/10 font-semibold text-primary" : occ.has(iso) ? "bg-[color-mix(in_oklch,var(--celebrate)_30%,transparent)] font-semibold text-celebrate-foreground dark:text-celebrate" : (lead + i) % 7 === weekend ? "text-primary" : "",
              )}>{num(i + 1, locale)}</span>
              <span className="flex h-1.5 gap-0.5">
                {people.slice(0, 3).map((p) => <span key={p.id} className="size-1.5 rounded-full bg-primary" />)}
                {!people.length && occ.has(iso) && <span className="size-1.5 rounded-full bg-celebrate" />}
              </span>
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-border">
      <div className="grid grid-cols-7 gap-px">
        {labels.map((l, i) => (
          <div key={l} className={cn("bg-muted/70 py-2.5 text-center text-xs font-semibold sm:text-sm", i === weekend ? "text-primary" : "text-muted-foreground")}>
            <span className="sm:hidden">{l}</span><span className="hidden sm:inline">{longLabels[i]}</span>
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => <OutsideDay key={`l${i}`} n={num(nativeDay(addDays(days[0], i - lead)), locale)} />)}
        {days.map((g, i) => {
          const iso = toISODate(g);
          const people = byDate.get(iso) ?? [];
          const events = occ.get(iso) ?? [];
          const isToday = iso === todayIso;
          const isWeekend = (lead + i) % 7 === weekend;
          const past = iso < todayIso;
          const has = people.length > 0;
          const body = (
            <>
              {/* Contents scale to the cell's own width (container queries), so nothing spills at any screen size. */}
              <div className="flex min-w-0 items-start justify-between gap-1">
                <span className={cn(
                  "tabular text-lg leading-none font-extrabold tracking-tight @[3.25rem]:text-2xl @[5.5rem]:text-[1.75rem]",
                  isToday ? "text-primary-foreground" : past ? "text-muted-foreground/45" : isWeekend ? "text-primary" : "text-foreground",
                )}>{num(i + 1, locale)}</span>
                <span className={cn("hidden min-w-0 flex-col items-end gap-1 text-[11px] @[4.5rem]:flex", isToday ? "text-primary-foreground/80" : "text-muted-foreground/60")}>
                  <span className="tabular">{num(otherDay(g), locale)}</span>
                  {isToday && <span className="hidden rounded-full bg-primary-foreground/20 px-1.5 py-px font-bold text-primary-foreground @[6.5rem]:inline">{t.calendarPage.today}</span>}
                </span>
              </div>
              <div className={cn("mt-auto grid min-w-0 gap-1", past && !isToday && "opacity-60")}>
                {events.length > 0 && (
                  <span className={cn("flex min-w-0 items-center gap-1 text-[11px] leading-tight @[7.5rem]:text-xs", isToday ? "text-primary-foreground/85" : "text-muted-foreground")} title={events.join("\n")}>
                    <span aria-hidden className="text-sm leading-none">{events[0].split(" ")[0]}</span>
                    <span className="hidden truncate @[5.5rem]:inline">{events[0].slice(events[0].indexOf(" ") + 1)}</span>
                    {events.length > 1 && <span className="hidden shrink-0 @[5.5rem]:inline">+{num(events.length - 1, locale)}</span>}
                  </span>
                )}
                {has && (
                  // Faces and names grow with the cell: 1 face + count, then 2 faces + count, then up to 3 faces + names.
                  <div className="flex min-w-0 items-center gap-0.5 @[7rem]:gap-1.5">
                    <div className="flex shrink-0 -space-x-1.5 rtl:space-x-reverse">
                      {people.slice(0, 3).map((p, k) => (
                        <ContactAvatar key={p.id} name={p.full_name} gender={p.gender} age={ageOn(p, g)} seed={p.id}
                          className={cn("size-5 ring-2 @[7rem]:size-6 @[7.5rem]:size-7", k === 1 && "hidden @[4.75rem]:block", k === 2 && "hidden @[7rem]:block", isToday ? "ring-primary" : "ring-card")} />
                      ))}
                    </div>
                    <span className={cn("hidden truncate text-xs font-semibold @[7rem]:inline @[7.5rem]:text-[13px]", isToday ? "text-primary-foreground" : "text-primary")}>
                      {people.length > 2 ? `${people[0].nickname || people[0].full_name.split(" ")[0]} +${num(people.length - 1, locale)}` : people.map((p) => p.nickname || p.full_name.split(" ")[0]).join("، ")}
                    </span>
                    {people.length > 1 && <span className={cn("tabular shrink-0 text-[10px] font-bold @[4.75rem]:hidden", isToday ? "text-primary-foreground" : "text-primary")}>+{num(people.length - 1, locale)}</span>}
                    {people.length > 2 && <span className={cn("tabular hidden shrink-0 text-[10px] font-bold @[4.75rem]:inline @[7rem]:hidden", isToday ? "text-primary-foreground" : "text-primary")}>+{num(people.length - 2, locale)}</span>}
                  </div>
                )}
              </div>
            </>
          );
          const cls = cn(
            "group @container relative flex min-h-[4.25rem] min-w-0 flex-col gap-2 overflow-hidden bg-card p-1.5 transition-colors sm:min-h-32 sm:p-2.5 xl:p-3",
            isWeekend && !isToday && "bg-[color-mix(in_oklch,var(--primary)_2.5%,var(--card))]",
            // Days with something on them stand out as a tinted, framed block: pomegranate for birthdays, gold for occasions.
            has && !isToday && "bg-[color-mix(in_oklch,var(--primary)_10%,var(--card))] shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--primary)_35%,transparent)] hover:bg-[color-mix(in_oklch,var(--primary)_15%,var(--card))]",
            !has && events.length > 0 && !isToday && "bg-[color-mix(in_oklch,var(--celebrate)_22%,var(--card))] shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--celebrate)_70%,transparent)] hover:bg-[color-mix(in_oklch,var(--celebrate)_30%,var(--card))]",
            isToday && "bg-primary",
            hrefFor && !isToday && !has && !events.length && "hover:bg-muted/60",
            // Selection is a data attribute so DaySelect can move it on the client.
            isToday ? "data-[selected=true]:shadow-[inset_0_0_0_2px_var(--primary-foreground)]" : "data-[selected=true]:z-10 data-[selected=true]:shadow-[inset_0_0_0_2px_var(--foreground)]",
          );
          const title = [...people.map((p) => `🎂 ${p.full_name}`), ...events].join("\n") || undefined;
          return hrefFor
            ? <Link key={iso} href={hrefFor(iso)} data-day={iso} data-selected={selected === iso} title={title} className={cls}>{body}</Link>
            : <div key={iso} title={title} className={cls}>{body}</div>;
        })}
        {Array.from({ length: trail }, (_, i) => <OutsideDay key={`t${i}`} n={num(nativeDay(addDays(days[days.length - 1], i + 1)), locale)} />)}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-card px-3 py-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-primary" />{t.calendarPage.today}</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-4 rounded-[3px] bg-[color-mix(in_oklch,var(--primary)_10%,var(--card))] ring-1 ring-[color-mix(in_oklch,var(--primary)_35%,transparent)]" />{t.calendarPage.birthdays}</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-4 rounded-[3px] bg-[color-mix(in_oklch,var(--celebrate)_22%,var(--card))] ring-1 ring-[color-mix(in_oklch,var(--celebrate)_70%,transparent)]" />{t.calendarPage.occasion}</span>
        <span className="tabular ms-auto hidden sm:inline">{calendar === "jalali" ? t.calendarPage.otherDayG : t.calendarPage.otherDayJ}</span>
      </div>
    </div>
  );
}
