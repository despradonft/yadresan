// Pure helpers for CSV/Excel import (unit-tested in src/core/core.test.ts style via import-parse.test.ts).
import { addDays, isValidBirthDate, localDate } from "@/core/index.ts";
import type { CalendarType, ContactInput, Relation } from "@/types/domain";

export const IMPORT_FIELDS = ["full_name", "nickname", "birth_date", "relation", "phone", "email", "telegram_username", "gift_ideas", "notes"] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

const latin = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

/** Header text -> field guess (Persian or English headers). */
export function guessField(header: string): ImportField | "" {
  const h = header.trim().toLowerCase();
  if (/^(name|full ?name|نام( و نام خانوادگی)?|نام کامل)$/.test(h)) return "full_name";
  if (/(nick|مستعار|لقب)/.test(h)) return "nickname";
  if (/(birth|تولد|تاریخ)/.test(h)) return "birth_date";
  if (/(relation|نسبت)/.test(h)) return "relation";
  if (/(phone|mobile|tel|موبایل|تلفن|شماره)/.test(h)) return "phone";
  if (/(mail|ایمیل)/.test(h)) return "email";
  if (/(telegram|تلگرام)/.test(h)) return "telegram_username";
  if (/(gift|کادو|هدیه)/.test(h)) return "gift_ideas";
  if (/(note|یادداشت|توضیح)/.test(h)) return "notes";
  return "";
}

/**
 * Parses "1370/05/14", "1370-5-14", "1991-08-05", "05/14" (no year) or a JS Date (Excel).
 * Years < 1700 are Jalali. Without a year the default calendar is used.
 */
export function parseBirthDate(value: unknown, defaultCalendar: CalendarType):
  { calendar: CalendarType; year: number | null; month: number; day: number } | null {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return { calendar: "gregorian", year: value.getUTCFullYear(), month: value.getUTCMonth() + 1, day: value.getUTCDate() };
  }
  const s = latin(String(value ?? "")).trim();
  let m = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/.exec(s);
  if (m) {
    const year = Number(m[1]);
    return { calendar: year < 1700 ? "jalali" : "gregorian", year, month: Number(m[2]), day: Number(m[3]) };
  }
  m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(s); // DD/MM/YYYY
  if (m) {
    const year = Number(m[3]);
    return { calendar: year < 1700 ? "jalali" : "gregorian", year, month: Number(m[2]), day: Number(m[1]) };
  }
  m = /^(\d{1,2})[/\-.](\d{1,2})$/.exec(s); // MM/DD without year
  if (m) return { calendar: defaultCalendar, year: null, month: Number(m[1]), day: Number(m[2]) };
  return null;
}

const RELATION_WORDS: Record<string, Relation> = {
  "دوست صمیمی": "close_friend", "close friend": "close_friend", "دوست": "friend", friend: "friend",
  "خانواده": "family", family: "family", "پارتنر": "partner", partner: "partner",
  "همسر": "spouse", "شوهر": "spouse", "خانم": "spouse", spouse: "spouse", wife: "spouse", husband: "spouse",
  "پدر": "father", "بابا": "father", father: "father", dad: "father", "مادر": "mother", "مامان": "mother", mother: "mother", mom: "mother",
  "پسر": "son", son: "son", "دختر": "daughter", daughter: "daughter",
  "خواهر": "sibling", "برادر": "sibling", "داداش": "sibling", "آبجی": "sibling", sister: "sibling", brother: "sibling", sibling: "sibling",
  "همکار": "colleague", colleague: "colleague", "آشنا": "acquaintance", acquaintance: "acquaintance",
};

export function rowToContact(row: Record<string, unknown>, mapping: Record<string, ImportField | "">, defaultCalendar: CalendarType):
  { ok: true; contact: ContactInput } | { ok: false; reason: string } {
  const get = (f: ImportField) => {
    const col = Object.keys(mapping).find((k) => mapping[k] === f);
    return col === undefined ? undefined : row[col];
  };
  const text = (f: ImportField, max: number) => {
    const v = String(get(f) ?? "").trim();
    return v ? v.slice(0, max) : null;
  };
  const full_name = text("full_name", 120);
  if (!full_name) return { ok: false, reason: "name" };
  const birth = parseBirthDate(get("birth_date"), defaultCalendar);
  // Same future-date rule as the server, so the preview count matches what gets imported.
  if (!birth || !isValidBirthDate(birth, addDays(localDate(new Date(), "UTC"), 1))) return { ok: false, reason: "birth_date" };

  const phoneRaw = latin(String(get("phone") ?? "")).replace(/[\s\-()]/g, "");
  const phone = /^\+?[0-9]{6,15}$/.test(phoneRaw) ? phoneRaw : null;
  const emailRaw = String(get("email") ?? "").trim().toLowerCase();
  const tg = String(get("telegram_username") ?? "").trim().replace(/^@/, "");

  return {
    ok: true,
    contact: {
      full_name,
      nickname: text("nickname", 60),
      gender: "unspecified",
      relation: RELATION_WORDS[String(get("relation") ?? "").trim().toLowerCase()] ?? "friend",
      birth_calendar: birth.calendar,
      birth_year: birth.year,
      birth_month: birth.month,
      birth_day: birth.day,
      phone,
      email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailRaw) ? emailRaw : null,
      telegram_username: /^[A-Za-z0-9_]{5,32}$/.test(tg) ? tg : null,
      telegram_chat_id: null,
      gift_ideas: text("gift_ideas", 4000),
      notes: text("notes", 4000),
      preferred_tone: null,
      occupation: null,
    },
  };
}
