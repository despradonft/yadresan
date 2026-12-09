import "server-only";
import { cookies } from "next/headers";
import type { Locale } from "@/types/domain";
import { dictionaries } from "./dict";

export const LOCALE_COOKIE = "locale";

export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return v === "en" ? "en" : "fa";
}

export async function getDict() {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}

type Dict = (typeof dictionaries)[Locale];
/** Page title in the user's language: `export const generateMetadata = pageTitle((t) => t.nav.calendar);` */
export const pageTitle = (pick: (t: Dict) => string) => async () => ({ title: pick((await getDict()).t) });
