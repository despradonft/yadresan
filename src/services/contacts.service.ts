import { addDays, gregorianToJalali, isValidBirthDate, localDate, normalizePersian, type BirthDate } from "@/core/index.ts";
import type { Contact, ContactEvent, ContactEventInput, ContactInput } from "@/types/domain";
import { must, type Db } from "./client";

export const toBirthDate = (c: Pick<Contact, "birth_calendar" | "birth_year" | "birth_month" | "birth_day">): BirthDate => ({
  calendar: c.birth_calendar,
  year: c.birth_year,
  month: c.birth_month,
  day: c.birth_day,
});

export async function listContacts(db: Db, opts: { search?: string; includeArchived?: boolean } = {}) {
  let q = db.from("contacts").select("*").order("full_name");
  if (!opts.includeArchived) q = q.eq("is_archived", false);
  if (opts.search?.trim()) {
    const s = normalizePersian(opts.search).replace(/[%,()]/g, " ");
    q = q.or(`full_name.ilike.%${s}%,nickname.ilike.%${s}%`);
  }
  return must(await q) as Contact[];
}

export async function getContact(db: Db, id: string) {
  return must(await db.from("contacts").select("*").eq("id", id).maybeSingle()) as Contact | null;
}

/** Names are stored normalized so Arabic/Persian letter variants find each other in search. */
function clean<T extends Partial<ContactInput>>(input: T): T {
  return {
    ...input,
    ...(input.full_name != null && { full_name: normalizePersian(input.full_name) }),
    ...(input.nickname != null && { nickname: normalizePersian(input.nickname) }),
  };
}

// A birth year in the future is a typo (e.g. 1410 for 1370); one day of slack covers every time zone.
const latestBirthDay = () => addDays(localDate(new Date(), "UTC"), 1);

function validate(input: ContactInput) {
  if (!isValidBirthDate(toBirthDate(input), latestBirthDay())) throw new Error("invalid_birth_date");
}

export async function createContact(db: Db, input: ContactInput) {
  validate(input);
  return must(await db.from("contacts").insert(clean(input)).select().single()) as Contact;
}

export async function updateContact(db: Db, id: string, input: Partial<ContactInput> & { avatar_path?: string | null }) {
  if (input.birth_calendar && input.birth_month && input.birth_day) validate(input as ContactInput);
  return must(await db.from("contacts").update(clean(input)).eq("id", id).select().single()) as Contact;
}

export async function deleteContact(db: Db, id: string) {
  must(await db.from("contacts").delete().eq("id", id));
}

/** Bulk insert for CSV/Excel/vCard import; anniversaries[i] belongs to rows[i]. Returns the number inserted. */
export async function importContacts(db: Db, rows: ContactInput[], anniversaries: (BirthDate | null)[] = []) {
  const today = latestBirthDay();
  const valid = rows.map((r, i) => ({ r: clean(r), a: anniversaries[i] ?? null })).filter(({ r }) => isValidBirthDate(toBirthDate(r), today));
  // Re-importing the same file (or a contact already added by hand) must not create duplicates: same name + birthday = same person.
  // Phone contacts arrive Gregorian while hand-added ones are usually Jalali, so compare the day in one calendar.
  // shortcut: without a birth year, 2001 is assumed for the conversion, which can be a day off near Esfand/Farvardin; fine for duplicate checks.
  const key = (c: Pick<ContactInput, "full_name" | "birth_calendar" | "birth_year" | "birth_month" | "birth_day">) => {
    const j = c.birth_calendar === "jalali" ? { m: c.birth_month, d: c.birth_day } : gregorianToJalali({ y: c.birth_year ?? 2001, m: c.birth_month, d: c.birth_day });
    return `${c.full_name}|${j.m}|${j.d}`;
  };
  const seen = new Set((must(await db.from("contacts").select("full_name, birth_calendar, birth_year, birth_month, birth_day")) as ContactInput[]).map(key));
  const fresh = valid.filter(({ r }) => !seen.has(key(r)) && !!seen.add(key(r)));
  let inserted = 0;
  for (let i = 0; i < fresh.length; i += 200) {
    const chunk = fresh.slice(i, i + 200);
    // PostgREST returns inserted rows in insert order, so ids line up with the chunk.
    const ids = must(await db.from("contacts").insert(chunk.map((x) => x.r)).select("id")) as { id: string }[];
    const events = chunk.flatMap(({ a }, k) => a && isValidBirthDate(a)
      ? [{ contact_id: ids[k].id, kind: "anniversary", title: null, calendar: a.calendar, year: a.year, month: a.month, day: a.day }] : []);
    if (events.length) must(await db.from("contact_events").insert(events));
    inserted += chunk.length;
  }
  return { inserted, rejected: rows.length - valid.length, duplicates: valid.length - fresh.length };
}

// ---- extra dates (anniversary, custom) ----
export const eventDate = (e: Pick<ContactEvent, "calendar" | "year" | "month" | "day">): BirthDate =>
  ({ calendar: e.calendar, year: e.year, month: e.month, day: e.day });

/** contactId omitted = all of the user's events (calendar, dashboard). */
export async function listEvents(db: Db, contactId?: string) {
  const q = db.from("contact_events").select("id, contact_id, kind, once, title, calendar, year, month, day").order("month").order("day");
  return must(await (contactId ? q.eq("contact_id", contactId) : q)) as ContactEvent[];
}

export async function saveEvent(db: Db, input: ContactEventInput & { id?: string }) {
  if (!isValidBirthDate(eventDate(input))) throw new Error("invalid_birth_date");
  const { id, ...row } = { ...input, title: input.title ? normalizePersian(input.title) : null };
  must(await (id ? db.from("contact_events").update(row).eq("id", id) : db.from("contact_events").insert(row)));
}

export async function deleteEvent(db: Db, id: string) {
  must(await db.from("contact_events").delete().eq("id", id));
}
