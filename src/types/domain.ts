// Row types mirroring supabase/migrations. Regenerate exact DB types with `npm run db:types`.
import type { CalendarType, Channel, Locale, Occupation, Relation, Tone } from "@/core/index.ts";

export type { CalendarType, Channel, Locale, Occupation, Relation, Tone };
import type { TuneId } from "@/lib/tunes";
export type Gender = "male" | "female" | "other" | "unspecified";
export type ThemePref = "system" | "light" | "dark";
export type JobStatus =
  | "pending" | "awaiting_approval" | "approved" | "processing" | "sent" | "failed" | "cancelled" | "skipped";

export const RELATIONS: Relation[] = ["close_friend", "friend", "family", "partner", "colleague", "acquaintance", "other", "father", "mother", "spouse", "son", "daughter", "sibling"];
/** Relation choices grouped for the contact form. */
export const RELATION_GROUPS: { key: "family" | "people"; items: Relation[] }[] = [
  { key: "family", items: ["mother", "father", "spouse", "daughter", "son", "sibling", "family"] },
  { key: "people", items: ["partner", "close_friend", "friend", "colleague", "acquaintance", "other"] },
];
export const TONES: Tone[] = ["friendly", "formal", "funny", "romantic"];
export const GENDERS: Gender[] = ["unspecified", "female", "male", "other"];
// shortcut: free launch has no SMS panel or Zarinpal (no revenue yet), so SMS reminders, credit and phone sign-in stay off; set true once both are set up.
export const SMS_ENABLED = false;
// Reminders reach the user as a notification (browser push, or local alarms in the phone app) and by email.
export const USER_CHANNELS: Channel[] = ["web_push", "email", ...(SMS_ENABLED ? ["sms" as const] : [])];

export type Profile = {
  id: string;
  display_name: string | null;
  locale: Locale;
  default_calendar: CalendarType;
  timezone: string;
  theme: ThemePref;
  default_send_time: string;
  telegram_chat_id: number | null;
  rubika_chat_id: string | null;
  sms_credit: number;
  phone: string | null;
  avatar_path: string | null;
  accent: Accent;
};

export const ACCENTS = ["anar", "firuzeh", "lajvard", "zafaran", "pesteh", "bademjan"] as const;
export type Accent = (typeof ACCENTS)[number];

export type SmsPackage = { id: string; sms_count: number; price_rial: number };
export type Payment = { id: string; package_id: string; sms_count: number; amount_rial: number; status: "pending" | "paid" | "failed"; ref_id: string | null; created_at: string };

export type Contact = {
  id: string;
  user_id: string;
  full_name: string;
  nickname: string | null;
  gender: Gender;
  relation: Relation;
  birth_calendar: CalendarType;
  birth_year: number | null;
  birth_month: number;
  birth_day: number;
  phone: string | null;
  email: string | null;
  telegram_username: string | null;
  telegram_chat_id: number | null;
  avatar_path: string | null;
  gift_ideas: string | null;
  notes: string | null;
  preferred_tone: Tone | null;
  occupation: Occupation | null;
  is_archived: boolean;
  created_at: string;
};

export type ContactInput = Omit<Contact, "id" | "user_id" | "created_at" | "avatar_path" | "is_archived"> & {
  is_archived?: boolean;
};

/** A contact's dates use the first two kinds; the user's own dates (contact_id null) any of them. */
export const EVENT_KINDS = ["anniversary", "first_meet", "memorial", "expiry", "custom"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export type ContactEvent = {
  id: string;
  /** null: one of the user's own dates */
  contact_id: string | null;
  kind: EventKind;
  /** a single date (an expiry), not every year */
  once: boolean;
  title: string | null;
  calendar: CalendarType;
  year: number | null;
  month: number;
  day: number;
};
export type ContactEventInput = Omit<ContactEvent, "id">;

export type ReminderRule = {
  id: string;
  contact_id: string | null;
  offset_days: number;
  remind_time: string;
  channels: Channel[];
  enabled: boolean;
};

export type MessageTemplate = {
  id: string;
  user_id: string | null;
  locale: Locale;
  tone: Tone;
  relation: Relation | null;
  title: string | null;
  body: string;
  requires_age: boolean;
  is_active: boolean;
};

export type CardTemplate = {
  id: string;
  user_id: string | null;
  name: string;
  background_path: string;
  width: number;
  height: number;
  layout: import("@/core/index.ts").CardLayout;
  tone?: Tone | null;
  /** Jalali month of a month card */
  month?: number | null;
  is_active: boolean;
};

export const WALL_OCCASIONS = ["birthday", "wedding", "graduation", "farewell", "baby", "get_well", "congrats", "other"] as const;
export type WallOccasion = (typeof WALL_OCCASIONS)[number];

export type WishWall = {
  id: string;
  user_id: string;
  contact_id: string | null;
  honoree: string;
  occasion: WallOccasion;
  for_me: boolean;
  age: number | null;
  card_template_id: string | null;
  tune: TuneId | null;
  reveal_at: string;
  share_token: string;
  reveal_token: string;
  require_approval: boolean;
  is_open: boolean;
  thanks: string | null;
  seen_at?: string | null;
  created_at: string;
};

export type WishEntry = {
  id: string;
  wall_id: string;
  author: string;
  message: string;
  sticker: string | null;
  photo_path: string | null;
  voice_path: string | null;
  approved: boolean;
  reply: string | null;
  loved: boolean;
  created_at: string;
};

export type ScheduledJob = {
  id: string;
  source_type: "reminder";
  contact_id: string | null; // null: a reminder about one of the user's own dates
  channel: Channel;
  occurrence_date: string;
  run_at: string;
  status: JobStatus;
  payload: { title?: string; body?: string; contact_name?: string; suggestion?: string };
  attempts: number;
  last_error: string | null;
  sent_at: string | null;
};

