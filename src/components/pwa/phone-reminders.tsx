"use client";
// Android app only: reminders are scheduled as local notifications on the phone itself. The APK is a WebView,
// and WebViews have no Web Push; local alarms also need no server push, Firebase or Google services.
import { Capacitor } from "@capacitor/core";
import { BackgroundRunner } from "@capacitor/background-runner";
import { LocalNotifications } from "@capacitor/local-notifications";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { num } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { phoneAlarmsOffAction, phoneRemindersAction } from "@/app/(app)/actions";

export const isNativeApp = () => Capacitor.isNativePlatform();
/** Must match BackgroundRunner.label in capacitor.config.ts. */
const RUNNER = "ir.yadresan.app.heartbeat";

/** On logout: clear the alarms and the check-in token, so a signed-out phone neither reminds nor vouches for the account. */
export async function clearPhoneReminders() {
  const pending = (await LocalNotifications.getPending()).notifications;
  if (pending.length) await LocalNotifications.cancel({ notifications: pending.map((n) => ({ id: n.id })) });
  await BackgroundRunner.dispatchEvent({ label: RUNNER, event: "setToken", details: { token: null } }).catch(() => {});
}

let running: Promise<number> | null = null;

/** Replaces every pending reminder on the phone with the current plan. Returns how many are scheduled. */
export function syncPhoneReminders(): Promise<number> {
  running ??= (async () => {
    try {
      if ((await LocalNotifications.checkPermissions()).display !== "granted") {
        await phoneAlarmsOffAction(); // nothing shows here: the server emails reminders instead
        return 0;
      }
      // Android holds a year of alarms, so the phone keeps reminding even if the app is not opened for months
      const { notices, token } = await phoneRemindersAction(Capacitor.getPlatform());
      // the background runner checks in with this token every ~12h, so the server knows the alarms are still here
      if (token) await BackgroundRunner.dispatchEvent({ label: RUNNER, event: "setToken", details: { token, url: location.origin } }).catch(() => {});
      const pending = (await LocalNotifications.getPending()).notifications;
      if (pending.length) await LocalNotifications.cancel({ notifications: pending.map((n) => ({ id: n.id })) });
      // up to 400 alarms: hand them over in batches rather than one huge bridge call
      for (let i = 0; i < notices.length; i += 50) {
        await LocalNotifications.schedule({
          notifications: notices.slice(i, i + 50).map((n) => ({
            id: n.id, title: n.title, body: n.body, extra: { url: n.url },
            // allowWhileIdle: fires in Doze; without the exact-alarm permission Android may delay it a few minutes
            schedule: { at: new Date(n.at), allowWhileIdle: true },
          })),
        });
      }
      return notices.length;
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Keeps the phone's reminders current: on open, on returning to the app, and after moving between pages (edits). */
export function PhoneReminders() {
  const path = usePathname();
  const router = useRouter();
  const last = useRef(0);

  useEffect(() => {
    if (!isNativeApp()) return;
    const sync = () => {
      last.current = Date.now();
      syncPhoneReminders().catch(() => {}); // offline or signed out: the next open tries again
    };
    sync();
    const onVisible = () => document.visibilityState === "visible" && sync();
    document.addEventListener("visibilitychange", onVisible);
    // tapping a reminder opens its page (the contact, the card studio, or the user's own dates)
    const tap = LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
      const url = a.notification.extra?.url;
      if (typeof url === "string" && url.startsWith("/")) router.push(url);
    });
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      tap.then((h) => h.remove());
    };
  }, [router]);

  useEffect(() => {
    // a page change usually follows a save; at most once a minute
    if (isNativeApp() && Date.now() - last.current > 60_000) {
      last.current = Date.now();
      syncPhoneReminders().catch(() => {});
    }
  }, [path]);

  return null;
}

/** Settings control inside the Android app (replaces the Web Push toggle there). */
export function PhoneNotifyToggle() {
  const { t, locale } = useT();
  const [state, setState] = useState<"loading" | "off" | "denied" | "on">("loading");
  const [count, setCount] = useState(0);
  const [exact, setExact] = useState(true);
  const [busy, setBusy] = useState(false);

  const apply = useCallback(async (p: string) => {
    setState(p === "granted" ? "on" : p === "denied" ? "denied" : "off");
    if (p === "granted") {
      setCount(await syncPhoneReminders());
      setExact((await LocalNotifications.checkExactNotificationSetting()).exact_alarm === "granted");
    }
  }, []);
  const refresh = useCallback(() => LocalNotifications.checkPermissions().then((r) => apply(r.display)), [apply]);
  useEffect(() => {
    LocalNotifications.checkPermissions().then((r) => apply(r.display)).catch(() => setState("off"));
  }, [apply]);

  async function enable() {
    setBusy(true);
    try {
      const p = (await LocalNotifications.requestPermissions()).display;
      if (p !== "granted") return setState("denied");
      await refresh();
      toast.success(t.settings.pushOn);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    // id 1: a one-off test; the next sync cancels whatever is still pending anyway
    await LocalNotifications.schedule({ notifications: [{ id: 1, title: `🔔 ${t.appName}`, body: t.settings.phoneTestBody, schedule: { at: new Date(new Date().getTime() + 3000), allowWhileIdle: true } }] });
    toast.success(t.settings.pushTestSent);
  }

  if (state === "loading") return null;
  if (state === "denied") return <p className="text-sm text-muted-foreground">{t.settings.phoneDenied}</p>;
  if (state === "off") return <Button onClick={enable} disabled={busy}>{t.settings.phoneEnable}</Button>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm text-emerald-600">✓ {t.settings.phoneOn.replace("{n}", num(count, locale))}</span>
      <Button variant="ghost" size="sm" onClick={test}>{t.settings.pushTest}</Button>
      {!exact && (
        <p className="flex basis-full flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {t.settings.phoneExact}
          <Button variant="outline" size="sm" onClick={() => LocalNotifications.changeExactNotificationSetting().then(refresh)}>{t.settings.phoneExactBtn}</Button>
        </p>
      )}
      <p className="basis-full text-xs text-muted-foreground">{t.settings.phoneHint} {t.settings.pushBatteryHint}</p>
    </div>
  );
}
