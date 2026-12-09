import { upcoming, type Occurrence } from "@/core/index.ts";
import * as contacts from "@/services/contacts.service";
import * as content from "@/services/content.service";
import type { Contact } from "@/types/domain";
import { getProfile, today } from "./data";
import { supabase } from "./supabase";

export type Person = { item: Contact; next: Occurrence };

/** Everyone with their next birthday, soonest first, plus signed photo links (storage is private). */
export async function loadPeople(search?: string) {
  const [profile, list] = await Promise.all([getProfile(), contacts.listContacts(supabase, { search })]);
  const from = today(profile.timezone);
  const people: Person[] = upcoming(list.map((c) => ({ ...c, birth: contacts.toBirthDate(c) })), from);
  const photos = await content.signedAvatarUrls(supabase, list.map((c) => c.avatar_path).filter((p): p is string => !!p));
  return { profile, from, people, photos };
}
