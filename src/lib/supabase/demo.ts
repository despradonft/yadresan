// Development-only fake Supabase (DEMO_MODE=1 with `next dev`) so the UI can be viewed without Docker/Supabase.
// shortcut: implements only the query-builder calls this app uses, in memory; data resets when the dev server restarts.
import { addDays, calendarMonthLength, GREETINGS, gregorianToJalali, localDate, SYSTEM_CARDS, zonedTimeToUtc } from "@/core/index.ts";

export const isDemo = process.env.DEMO_MODE === "1" && process.env.NODE_ENV !== "production";

type Row = Record<string, unknown>;
const USER = { id: "00000000-0000-4000-8000-000000000001", email: "demo@example.com" };
const uid = () => crypto.randomUUID();

function seed(): Record<string, Row[]> {
  const today = localDate(new Date(), "Asia/Tehran");
  // [name, nickname, relation, gender, days from today, calendar, birth year, phone]
  const people: [string, string | null, string, string, number, "jalali" | "gregorian", number | null, string | null][] = [
    ["سارا محمدی", "سارا", "close_friend", "female", 0, "jalali", 1372, "09121234567"],
    ["امیر نوری", "امیر", "friend", "male", 0, "jalali", 1368, "09351234567"],
    ["پریا شریفی", null, "colleague", "female", 15, "jalali", 1375, null],
    ["علی رضایی", null, "colleague", "male", 1, "jalali", 1365, "09351112233"],
    ["مریم کریمی", "مری", "sibling", "female", 4, "jalali", 1380, null],
    ["الهام کاظمی", "الی", "friend", "female", 9, "jalali", 1373, "09124443322"],
    ["رضا احمدی", null, "father", "male", 15, "jalali", null, "09129998877"],
    ["نگار حسینی", "نگی", "spouse", "female", 23, "jalali", 1375, "09125556677"],
    ["محمد صادقی", null, "acquaintance", "male", 41, "jalali", 1360, null],
    ["زهرا موسوی", null, "friend", "female", 77, "jalali", 1378, "09137778899"],
    ["حمید توکلی", null, "colleague", "male", 130, "jalali", 1368, null],
    ["آرسام کریمی", "آرسام", "son", "male", 52, "jalali", 1397, null],
    ["فخری صالحی", "مادرجون", "mother", "female", 96, "jalali", 1330, "09131234500"],
    ["فاطمه نوری", "فاطی", "close_friend", "female", 200, "jalali", 1370, "09188887766"],
  ];
  // a few jobs so occupation days show up (15 Azar accountants, 16 Azar students, 26 Azar drivers)
  const jobs: Record<string, string> = { "پریا شریفی": "accountant", "زهرا موسوی": "university_student", "حمید توکلی": "driver", "امیر نوری": "engineer", "علی رضایی": "teacher" };
  const contacts = people.map(([full_name, nickname, relation, gender, d, cal, year, phone]) => {
    const g = addDays(today, d);
    const n = cal === "jalali" ? gregorianToJalali(g) : g;
    return {
      id: uid(), user_id: USER.id, full_name, nickname, relation, gender, birth_calendar: cal, birth_year: year,
      birth_month: n.m, birth_day: n.d, phone, email: null, telegram_username: null, telegram_chat_id: null,
      avatar_path: null, gift_ideas: d < 10 ? "کتاب، گل، کارت هدیه" : null, notes: null, preferred_tone: null, occupation: jobs[full_name] ?? null,
      is_archived: false, created_at: new Date().toISOString(),
    };
  });
  const now = Date.now();
  // Reminders for the user; the last-day ones carry a suggested greeting, like real ones.
  const job = (i: number, status: string, hours: number, title: string, body: string, channel: string, suggestion?: string, last_error: string | null = null) => ({
    id: uid(), user_id: USER.id, source_type: "reminder", source_id: uid(),
    contact_id: contacts[i].id, channel, occurrence_date: new Date(now).toISOString().slice(0, 10),
    run_at: new Date(now + hours * 3_600_000).toISOString(), status, attempts: status === "failed" ? 5 : 0, last_error,
    sent_at: status === "sent" ? new Date(now + hours * 3_600_000).toISOString() : null,
    payload: { title, body, contact_name: contacts[i].full_name, ...(suggestion && { suggestion }) },
  });
  const sys = (locale: string, tone: string, relation: string | null, title: string, body: string) =>
    ({ id: uid(), user_id: null, locale, tone, relation, title, body, requires_age: body.includes("{age}"), is_active: true });
  const cards = SYSTEM_CARDS.map((c) => ({ id: uid(), user_id: null, name: c.name, background_path: `system/${c.file}`, width: c.width, height: c.height, layout: c.layout, tone: c.tone, month: c.month ?? null, is_active: true }));
  const wall = (ci: number, share_token: string, reveal_token: string, file: string, tune: string) => ({
    id: uid(), user_id: USER.id, contact_id: contacts[ci].id, honoree: contacts[ci].nickname || contacts[ci].full_name, occasion: "birthday", for_me: false,
    age: people[ci][6] ? gregorianToJalali(addDays(today, people[ci][4])).y - people[ci][6] : null,
    card_template_id: cards.find((c) => c.background_path.endsWith(file))?.id ?? null, tune, share_token, reveal_token,
    reveal_at: zonedTimeToUtc(addDays(today, people[ci][4]), "00:00", "Asia/Tehran").toISOString(), require_approval: false, is_open: true, thanks: null, seen_at: null, created_at: new Date(now - 86_400_000).toISOString(),
  });
  const walls = [
    wall(0, "demo-share-sara-0000000000", "demo-reveal-sara-000000000", "balloons.png", "hb-piano"),
    wall(3, "demo-share-ali-00000000000", "demo-reveal-ali-0000000000", "gold.png", "party"),
  ];
  return {
    profiles: [{ id: USER.id, display_name: "مریم رستمی", locale: "fa", default_calendar: "jalali", timezone: "Asia/Tehran", theme: "system", default_send_time: "09:00:00", telegram_chat_id: null, rubika_chat_id: null, sms_credit: 10, phone: "989121234567", avatar_path: null, accent: "anar" }],
    sms_packages: [
      { id: "sms_50", sms_count: 50, price_rial: 300000, sort: 1, is_active: true },
      { id: "sms_200", sms_count: 200, price_rial: 1000000, sort: 2, is_active: true },
      { id: "sms_1000", sms_count: 1000, price_rial: 4000000, sort: 3, is_active: true },
    ],
    payments: [],
    contacts,
    reminder_rules: [
      { id: uid(), user_id: USER.id, contact_id: null, offset_days: 7, remind_time: "09:00:00", channels: ["web_push", "email"], enabled: true },
      { id: uid(), user_id: USER.id, contact_id: null, offset_days: 1, remind_time: "09:00:00", channels: ["web_push"], enabled: true },
      { id: uid(), user_id: USER.id, contact_id: null, offset_days: 0, remind_time: "08:00:00", channels: ["web_push"], enabled: true },
    ],
    message_templates: GREETINGS.map((g) => sys(g.locale, g.tone, g.relation, g.title, g.body)),
    card_templates: cards,
    // Sara's birthday is today, so her wall is already open; Ali's opens at midnight.
    wish_walls: walls,
    wish_entries: [
      ["مریم", "سارا جونم تولدت مبارک! امسال سال تو باشه، پر از سفر و خنده و آرزوهای برآورده‌شده 🎈", "partying-face"],
      ["امیر", "رفیق قدیمی! یادته تولد پارسال چقدر خندیدیم؟ امسال جبران می‌کنیم.", "birthday-cake"],
      ["نگار", "به بهترین همکلاسی دنیا؛ مرسی که همیشه هستی 💛", "sunflower"],
      ["الهام", "صد سال به این سال‌ها 🌸", "bouquet"],
      ["رضا", "تولدت مبارک دخترم. همیشه سربلند باشی.", "red-heart"],
      ["پریا", "کیک یادت نره! منتظر دعوتیم 😄", null],
    ].map(([author, message, sticker], i) => ({ id: uid(), wall_id: walls[0].id, author, message, sticker, photo_path: null, voice_path: null, approved: true, loved: false, reply: null, created_at: new Date(now - (60 - i) * 60_000).toISOString() })),
    contact_events: [
      [5, "anniversary", null, 3, 1395],
      [9, "custom", "روز آشنایی", 12, null],
    ].map(([ci, kind, title, d, year]) => {
      const j = gregorianToJalali(addDays(today, d as number));
      return { id: uid(), user_id: USER.id, contact_id: contacts[ci as number].id as string | null, kind, once: false, title, calendar: "jalali", year, month: j.m, day: j.d };
    }).concat(
      // the user's own dates (no contact)
      ([[null, "anniversary", null, 20, 1396], [null, "memorial", "پدربزرگ", 6, 1398]] as const).map(([, kind, title, d, year]) => {
        const j = gregorianToJalali(addDays(today, d));
        return { id: uid(), user_id: USER.id, contact_id: null, kind, once: false, title, calendar: "jalali", year, month: j.m, day: j.d };
      }),
      (() => {
        // a card expiring at the end of next month
        const j = gregorianToJalali(addDays(today, 30));
        return [{ id: uid(), user_id: USER.id, contact_id: null, kind: "expiry", once: true, title: "کارت ملت", calendar: "jalali", year: j.y, month: j.m, day: calendarMonthLength("jalali", j.y, j.m) }];
      })(),
    ),
    push_subscriptions: [],
    scheduled_jobs: [
      // Indices follow the contacts list above: 0 سارا, 3 علی, 4 مریم, 5 الهام.
      job(0, "sent", -2, "🎂 تولد سارا امروز (۳۳ سالگی)", "یادت نره تبریک بگی!", "web_push", "سارا جان! تولدت مبارک رفیق 🎂 خوشحالم که تو زندگیمی."),
      job(3, "pending", 6, "🎂 تولد علی رضایی فردا (۴۰ سالگی)", "یادت نره تبریک بگی!", "web_push", "علی رضایی گرامی، زادروزتان خجسته باد."),
      job(5, "pending", 46, "🎂 تولد الی ۷ روز دیگر (۳۲ سالگی)", "ایده‌های کادو: کتاب، گل، کارت هدیه", "email"),
      job(4, "sent", -72, "🎂 تولد مری ۷ روز دیگر (۲۵ سالگی)", "ایده‌های کادو: کتاب، گل، کارت هدیه", "email"),
    ],
  };
}

const g = globalThis as unknown as { __demoDb?: Record<string, Row[]> };
const db = () => (g.__demoDb ??= seed());
const files = ((globalThis as unknown as { __demoFiles?: Map<string, string> }).__demoFiles ??= new Map());

type Filter = (r: Row) => boolean;
const cmp = (a: unknown, b: unknown) => (a == null ? -1 : b == null ? 1 : a < b ? -1 : a > b ? 1 : 0);

/** Parses the two `or()` shapes used in services: ilike pairs and "status.in.(...),run_at.lt.X". */
function orFilter(expr: string): Filter {
  const parts = expr.split(/,(?![^(]*\))/).map((p) => {
    const [col, op, ...rest] = p.split(".");
    const val = rest.join(".");
    if (op === "ilike") { const s = val.replace(/%/g, "").toLowerCase(); return (r: Row) => String(r[col] ?? "").toLowerCase().includes(s); }
    if (op === "in") { const set = val.replace(/[()]/g, "").split(","); return (r: Row) => set.includes(String(r[col])); }
    if (op === "lt") return (r: Row) => String(r[col]) < val;
    return () => false;
  });
  return (r) => parts.some((f) => f(r));
}

class Query implements PromiseLike<{ data: unknown; error: null; count: number | null }> {
  private filters: Filter[] = [];
  private sort: [string, boolean][] = [];
  private max = Infinity;
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private payload: Row[] = [];
  private patch: Row = {};
  private one: "single" | "maybe" | null = null;
  private head = false;
  private wantCount = false;
  private conflict: string[] = [];
  constructor(private table: string) {}

  select(_cols?: string, opts?: { count?: string; head?: boolean }) { this.head = !!opts?.head; this.wantCount = !!opts?.count; return this; }
  insert(rows: Row | Row[]) { this.op = "insert"; this.payload = [rows].flat(); return this; }
  upsert(rows: Row | Row[], opts?: { onConflict?: string }) { this.op = "upsert"; this.payload = [rows].flat(); this.conflict = opts?.onConflict?.split(",") ?? ["id"]; return this; }
  update(patch: Row) { this.op = "update"; this.patch = patch; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
  in(c: string, v: unknown[]) { this.filters.push((r) => v.includes(r[c])); return this; }
  is(c: string, v: null) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  not(c: string, _op: "is", v: null) { this.filters.push((r) => (r[c] ?? null) !== v); return this; }
  or(expr: string) { this.filters.push(orFilter(expr)); return this; }
  order(c: string, o?: { ascending?: boolean }) { this.sort.push([c, o?.ascending !== false]); return this; }
  limit(n: number) { this.max = n; return this; }
  range(from: number, to: number) { this.max = to - from + 1; return this; }
  single() { this.one = "single"; return this; }
  maybeSingle() { this.one = "maybe"; return this; }

  private run() {
    const rows = (db()[this.table] ??= []);
    const match = (r: Row) => this.filters.every((f) => f(r));
    let out: Row[];
    if (this.op === "insert" || this.op === "upsert") {
      out = this.payload.map((p) => {
        const existing = this.op === "upsert" ? rows.find((r) => this.conflict.every((k) => r[k] === p[k])) : undefined;
        if (existing) return Object.assign(existing, p);
        // Column defaults the real schema applies (contacts.is_archived = false).
        const row = { id: uid(), user_id: USER.id, created_at: new Date().toISOString(), is_active: true, ...(this.table === "contacts" && { is_archived: false }), ...p };
        rows.push(row);
        return row;
      });
    } else if (this.op === "update") {
      out = rows.filter(match).map((r) => Object.assign(r, this.patch));
    } else if (this.op === "delete") {
      out = rows.filter(match);
      db()[this.table] = rows.filter((r) => !match(r));
    } else {
      out = rows.filter(match);
      for (const [c, asc] of [...this.sort].reverse()) out = [...out].sort((a, b) => (asc ? 1 : -1) * cmp(a[c], b[c]));
      out = out.slice(0, this.max);
    }
    const copy = structuredClone(out);
    const count = this.wantCount ? copy.length : null;
    if (this.head) return { data: null, error: null, count };
    if (this.one) return { data: copy[0] ?? null, error: null, count };
    return { data: copy, error: null, count };
  }

  then<A, B>(ok?: (v: { data: unknown; error: null; count: number | null }) => A | PromiseLike<A>, bad?: (e: unknown) => B | PromiseLike<B>) {
    return Promise.resolve().then(() => this.run()).then(ok, bad);
  }
}

const done = (data: unknown = null) => Promise.resolve({ data, error: null });

/** The RPCs the app calls, played against the in-memory store. */
function rpc(fn: string, args: Record<string, unknown> = {}) {
  const t = db();
  const profile = t.profiles[0];
  switch (fn) {
    case "start_payment": {
      const pkg = t.sms_packages.find((p) => p.id === args.p_package);
      if (!pkg) return Promise.resolve({ data: null, error: { message: "unknown package" } });
      const row = { id: uid(), user_id: USER.id, package_id: pkg.id, sms_count: pkg.sms_count, amount_rial: pkg.price_rial, authority: args.p_authority, status: "pending", ref_id: null, created_at: new Date().toISOString() };
      t.payments.push(row);
      return done(row.id);
    }
    case "complete_payment": {
      const pay = t.payments.find((p) => p.authority === args.p_authority && p.status === "pending");
      if (!pay) return done(0);
      Object.assign(pay, { status: "paid", ref_id: args.p_ref_id });
      profile.sms_credit = Number(profile.sms_credit) + Number(pay.sms_count);
      return done(pay.sms_count);
    }
    case "fail_payment": {
      const pay = t.payments.find((p) => p.authority === args.p_authority && p.status === "pending");
      if (pay) pay.status = "failed";
      return done();
    }
    default: return done();
  }
}

export function demoClient() {
  return {
    from: (t: string) => new Query(t),
    rpc,
    auth: {
      getUser: () => done({ user: USER }),
      signOut: () => done(),
      signInWithPassword: () => done({ user: USER }),
      signInWithOtp: () => done(),
      // shortcut: demo accepts the fixed code 123456 for any number.
      verifyOtp: ({ token }: { token: string }) => token === "123456" ? done({ user: USER }) : Promise.resolve({ data: null, error: { message: "invalid code" } }),
      exchangeCodeForSession: () => done(),
    },
    storage: {
      from: () => ({
        // Uploaded files live in memory as data URLs so photos show up in the demo too.
        upload: async (path: string, file: Blob) => {
          files.set(path, `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`);
          return { data: { path }, error: null };
        },
        createSignedUrls: (paths: string[]) => done(paths.map((path) => ({ path, signedUrl: files.get(path) ?? null }))),
        remove: (paths: string[]) => { for (const p of paths) files.delete(p); return done(); },
        getPublicUrl: (path: string) => ({ data: { publicUrl: `/demo-assets/${path.split("/").pop()}` } }),
      }),
    },
  };
}
