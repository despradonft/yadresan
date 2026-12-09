"use client";
// Notifications are the main way reminders reach the user: if they are off, say so on the home page.
import { LocalNotifications } from "@capacitor/local-notifications";
import { BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import { LinkButton } from "@/components/link-button";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { isNativeApp } from "./phone-reminders";

const KEY = "notify-nudge-later";
const SNOOZE_MS = 7 * 24 * 3600 * 1000;

async function notificationsOff(): Promise<boolean> {
  if (Number(localStorage.getItem(KEY) ?? 0) > Date.now()) return false;
  if (isNativeApp()) return (await LocalNotifications.checkPermissions()).display !== "granted";
  // a browser that cannot do push, or a server without push keys: nothing for the user to turn on
  if (!("serviceWorker" in navigator && "PushManager" in window && process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return !(await reg?.pushManager.getSubscription());
}

export function NotifyNudge() {
  const { t } = useT();
  const [show, setShow] = useState(false);

  useEffect(() => {
    notificationsOff().then(setShow, () => {});
  }, []);

  if (!show) return null;
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
      <BellOff className="size-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{t.dashboard.notifyOff}</p>
        <p className="text-xs text-muted-foreground">{t.dashboard.notifyOffHint}</p>
      </div>
      <div className="flex gap-2">
        <Button
          variant="ghost" size="sm"
          onClick={() => { localStorage.setItem(KEY, String(Date.now() + SNOOZE_MS)); setShow(false); }}
        >
          {t.dashboard.notifyLater}
        </Button>
        <LinkButton href="/settings#push" size="sm">{t.dashboard.notifyTurnOn}</LinkButton>
      </div>
    </div>
  );
}
