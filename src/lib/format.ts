import { gregorianToJalali, toPersianDigits, type YMD } from "@/core/index.ts";
import type { CalendarType, ContactEvent, Locale } from "@/types/domain";
import { dictionaries } from "./i18n/dict";

export const num = (n: number | string, locale: Locale) => (locale === "fa" ? toPersianDigits(n) : String(n));

/** "14 Azar 1405" style date in the chosen calendar. */
export function formatDate(g: YMD, calendar: CalendarType, locale: Locale) {
  const t = dictionaries[locale];
  if (calendar === "jalali") {
    const j = gregorianToJalali(g);
    return `${num(j.d, locale)} ${t.jalaliMonths[j.m - 1]} ${num(j.y, locale)}`;
  }
  return `${num(g.d, locale)} ${t.gregorianMonths[g.m - 1]} ${num(g.y, locale)}`;
}

/** Birth date as entered, in its own calendar. */
export function formatBirth(c: { birth_calendar: CalendarType; birth_year: number | null; birth_month: number; birth_day: number }, locale: Locale) {
  const t = dictionaries[locale];
  const months = c.birth_calendar === "jalali" ? t.jalaliMonths : t.gregorianMonths;
  return `${num(c.birth_day, locale)} ${months[c.birth_month - 1]}${c.birth_year ? ` ${num(c.birth_year, locale)}` : ""}`;
}

export function formatDateTime(iso: string, locale: Locale, timeZone: string) {
  return new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-GB", {
    timeZone, dateStyle: "medium", timeStyle: "short",
  }).format(new Date(iso));
}

export function daysLabel(days: number, locale: Locale) {
  const t = dictionaries[locale];
  if (days === 0) return t.common.today;
  if (days === 1) return t.common.tomorrow;
  return `${num(days, locale)} ${t.common.days}`;
}

/** Longest the day can be in a month when the year may be unknown (Feb 29, Esfand 30 allowed). */
export const maxDayOf = (calendar: CalendarType, month: number) =>
  calendar === "jalali" ? (month <= 6 ? 31 : 30) : month === 2 ? 29 : [4, 6, 9, 11].includes(month) ? 30 : 31;

export const EVENT_EMOJI = { anniversary: "💍", first_meet: "💞", memorial: "🕯️", expiry: "💳", custom: "📌" } as const;

/** "💍 سالگرد ازدواج · سارا", "🕯️ سالگرد درگذشت پدربزرگ", "💳 انقضای کارت ملت". who: the contact, if any. */
export function eventLabel(e: Pick<ContactEvent, "kind" | "title">, locale: Locale, who?: string | null) {
  const t = dictionaries[locale];
  const prefix = (t.contacts.eventPrefix as Partial<Record<ContactEvent["kind"], string>>)[e.kind];
  const name = e.title ? (prefix ? `${prefix} ${e.title}` : e.title) : t.contacts.eventKinds[e.kind];
  return `${EVENT_EMOJI[e.kind]} ${name}${who ? ` · ${who}` : ""}`;
}
