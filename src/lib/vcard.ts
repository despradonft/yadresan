// Phone contact exports (.vcf, vCard 2.1/3.0/4.0) -> contacts with a birthday (+ anniversary).
// Relative imports only: also run by node's test runner.
import { gregorianToJalali, isValidBirthDate, type BirthDate } from "../core/index.ts";
import type { CalendarType, ContactInput } from "../types/domain.ts";

export type VcardEntry = { name: string; contact: ContactInput | null; anniversary: BirthDate | null };

/** Android writes non-Latin names as QUOTED-PRINTABLE UTF-8 bytes. */
function decodeQP(s: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(s.slice(i + 1, i + 3))) { bytes.push(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(...new TextEncoder().encode(s[i]));
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

const unescape = (s: string) => s.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim();

/** vCard dates: 1990-12-25, 19901225, --1225, --12-25 (no year), optionally with a time part. Gregorian. */
function parseVDate(v: string): { year: number | null; month: number; day: number } | null {
  const s = v.trim().slice(0, 10);
  let m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(s);
  if (m) return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  m = /^--(\d{2})-?(\d{2})$/.exec(s);
  if (m) return { year: null, month: Number(m[1]), day: Number(m[2]) };
  return null;
}

/** Year known + Jalali user: store the exact Jalali date; without a year the Gregorian day is all we know. */
function toBirth(d: { year: number | null; month: number; day: number }, cal: CalendarType): BirthDate | null {
  const g: BirthDate = { calendar: "gregorian", ...d };
  if (!isValidBirthDate(g)) return null;
  if (cal === "jalali" && d.year != null) {
    const j = gregorianToJalali({ y: d.year, m: d.month, d: d.day });
    return { calendar: "jalali", year: j.y, month: j.m, day: j.d };
  }
  return g;
}

function phoneOf(v: string): string | null {
  const p = v.replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0)).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))
    .replace(/[\s\-().]/g, "").replace(/^00/, "+");
  return /^\+?[0-9]{6,15}$/.test(p) ? p : null;
}

export function parseVcards(text: string, defaultCalendar: CalendarType): VcardEntry[] {
  // Unfold: RFC folding (newline + space) and QP soft breaks ("=" at line end).
  const lines = text.replace(/\r\n?/g, "\n").replace(/=\n/g, "").replace(/\n[ \t]/g, "").split("\n");
  const out: VcardEntry[] = [];
  let card: Record<string, string[]> | null = null;

  for (const line of lines) {
    if (/^BEGIN:VCARD/i.test(line)) { card = {}; continue; }
    if (/^END:VCARD/i.test(line)) { if (card) out.push(toEntry(card, defaultCalendar)); card = null; continue; }
    if (!card) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const [rawKey, ...params] = line.slice(0, i).split(";");
    const key = rawKey.replace(/^item\d+\./i, "").toUpperCase();
    let value = line.slice(i + 1);
    if (params.some((p) => /QUOTED-PRINTABLE/i.test(p))) value = decodeQP(value);
    const tagged = key === "TEL" && params.some((p) => /CELL/i.test(p)) ? "TEL_CELL" : key;
    (card[tagged] ??= []).push(value);
  }
  return out;
}

function toEntry(c: Record<string, string[]>, cal: CalendarType): VcardEntry {
  const first = (k: string) => (c[k]?.[0] != null ? unescape(c[k][0]) : "");
  const n = first("N").split(";");
  const name = (first("FN") || [n[1], n[2], n[0]].filter(Boolean).join(" ")).replace(/\s+/g, " ").trim().slice(0, 120);

  let bday = c.BDAY?.[0] ? parseVDate(c.BDAY[0]) : null;
  let anniv = (c.ANNIVERSARY ?? c["X-ANNIVERSARY"])?.[0] ? parseVDate((c.ANNIVERSARY ?? c["X-ANNIVERSARY"])[0]) : null;
  // Android: X-ANDROID-CUSTOM:vnd.android.cursor.item/contact_event;<date>;<type>;  (1 anniversary, 3 birthday)
  for (const v of c["X-ANDROID-CUSTOM"] ?? []) {
    const [mime, date, type] = v.split(";");
    if (!/contact_event/.test(mime)) continue;
    const d = parseVDate(date ?? "");
    if (type === "3") bday ??= d;
    if (type === "1") anniv ??= d;
  }

  const birth = bday && toBirth(bday, cal);
  const email = first("EMAIL").toLowerCase();
  const contact: ContactInput | null = name && birth ? {
    full_name: name,
    nickname: first("NICKNAME").slice(0, 60) || null,
    gender: "unspecified",
    relation: "friend",
    birth_calendar: birth.calendar,
    birth_year: birth.year,
    birth_month: birth.month,
    birth_day: birth.day,
    phone: phoneOf(first("TEL_CELL") || first("TEL")),
    email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null,
    telegram_username: null,
    telegram_chat_id: null,
    gift_ideas: null,
    notes: first("NOTE").slice(0, 4000) || null,
    preferred_tone: null,
    occupation: null,
  } : null;
  return { name, contact, anniversary: anniv ? toBirth(anniv, cal) : null };
}
