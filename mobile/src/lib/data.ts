import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { gregorianToJalali, localDate, toPersianDigits, type YMD } from "@/core/index.ts";
import * as settings from "@/services/settings.service";
import type { Profile } from "@/types/domain";
import { t } from "./i18n";
import { supabase } from "./supabase";

/** Loads when the screen comes into view, so edits made on another screen show up on return. */
export function useScreenData<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [pulling, setPulling] = useState(false);
  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true }));
    return load().then((data) => setState({ data, error: null, loading: false }), (e) => {
      console.error(e);
      setState((s) => ({ ...s, error: t.common.error, loading: false }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  /** For pull-to-refresh: the spinner shows only while a pull is loading, not on every return to the screen. */
  const refresh = useCallback(() => { setPulling(true); reload().finally(() => setPulling(false)); }, [reload]);
  return { ...state, reload, refresh, pulling };
}

let profile: Promise<Profile> | null = null;
/** Cached for the session: timezone and name change rarely; settings clears it after saving. */
export const getProfile = (fresh = false) => (profile = !fresh && profile ? profile : settings.getProfile(supabase).catch((e) => { profile = null; throw e; }));
export const forgetProfile = () => { profile = null; };

export const today = (tz: string) => localDate(new Date(), tz);
export const fa = (n: number | string) => toPersianDigits(n);
const WEEKDAYS = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
export const weekday = (g: YMD) => WEEKDAYS[new Date(Date.UTC(g.y, g.m - 1, g.d)).getUTCDay()];
/** "۱۴ مرداد" (with the year when asked), from a Gregorian date. */
export function jalaliText(g: YMD, withYear = false) {
  const j = gregorianToJalali(g);
  return `${fa(j.d)} ${t.jalaliMonths[j.m - 1]}${withYear ? ` ${fa(j.y)}` : ""}`;
}
export function daysText(n: number) {
  return n === 0 ? t.common.today : n === 1 ? t.common.tomorrow : `${fa(n)} ${t.dashboard.daysLeft}`;
}
