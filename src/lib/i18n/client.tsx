"use client";
import { createContext, useContext } from "react";
import type { Locale } from "@/types/domain";
import { dictionaries } from "./dict";

const LocaleContext = createContext<Locale>("fa");

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useT() {
  const locale = useContext(LocaleContext);
  return { locale, t: dictionaries[locale] };
}
