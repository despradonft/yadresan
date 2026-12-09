import Papa from "papaparse";
import { type NextRequest } from "next/server";
import { addDays, buildIcs, localDate, nextBirthday, type IcsEvent } from "@/core/index.ts";
import { num } from "@/lib/format";
import { getDict } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { exportAll } from "@/services/content.service";
import { listContacts, toBirthDate } from "@/services/contacts.service";
import { getProfile } from "@/services/settings.service";

/** Backup download: full JSON (RLS limits it to the signed-in user's rows), contacts CSV, or an .ics for the phone's calendar. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return new Response("unauthorized", { status: 401 });
  const stamp = new Date().toISOString().slice(0, 10);

  if (request.nextUrl.searchParams.get("format") === "ics") {
    const [{ t, locale }, profile, contacts] = await Promise.all([getDict(), getProfile(supabase), listContacts(supabase)]);
    // Jalali birthdays move on the Gregorian calendar, so a yearly RRULE would drift: list the next 10 years explicitly.
    const today = localDate(new Date(), profile.timezone);
    const events: IcsEvent[] = contacts.flatMap((c) => {
      const out: IcsEvent[] = [];
      for (let i = 0, from = today; i < 10; i++) {
        const o = nextBirthday(toBirthDate(c), from);
        out.push({
          uid: `${c.id}-${o.nativeYear}@yadresan`, date: o.date,
          summary: `🎂 ${t.settings.icsBirthday} ${c.full_name}${o.age != null ? ` (${num(o.age, locale)} ${t.dashboard.turns})` : ""}`,
          description: c.gift_ideas ? `${t.contacts.giftIdeas}: ${c.gift_ideas}` : undefined,
        });
        from = addDays(o.date, 1);
      }
      return out;
    });
    return new Response(buildIcs(t.appName, events), {
      headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="birthdays-${stamp}.ics"` },
    });
  }

  if (request.nextUrl.searchParams.get("format") === "csv") {
    const COLS = ["full_name", "nickname", "gender", "relation", "birth_calendar", "birth_year", "birth_month", "birth_day", "phone", "email", "telegram_username", "telegram_chat_id", "gift_ideas", "notes", "preferred_tone", "occupation", "is_archived"] as const;
    const rows = (await listContacts(supabase, { includeArchived: true })).map((c) => Object.fromEntries(COLS.map((k) => [k, c[k]])));
    return new Response("\uFEFF" + Papa.unparse(rows), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="contacts-${stamp}.csv"` },
    });
  }
  return new Response(JSON.stringify(await exportAll(supabase), null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="birthday-backup-${stamp}.json"` },
  });
}
