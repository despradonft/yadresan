"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { deletePushSubscriptionAction, savePushSubscriptionAction, sendTestPushAction } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { isNativeApp, PhoneNotifyToggle } from "./phone-reminders";

const noopSubscribe = () => () => {};

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function PushToggle() {
  // inside the Android app there is no Web Push: reminders are local notifications on the phone
  const native = useSyncExternalStore(noopSubscribe, isNativeApp, () => false);
  return native ? <PhoneNotifyToggle /> : <WebPushToggle />;
}

function WebPushToggle() {
  const { t } = useT();
  // null on the server, real capability check in the browser
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => "serviceWorker" in navigator && "PushManager" in window && !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    () => null,
  );
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (supported) navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then(setSub);
  }, [supported]);

  async function enable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      if ((await Notification.requestPermission()) !== "granted") throw new Error("permission denied");
      const s = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
      });
      const json = s.toJSON();
      const r = await savePushSubscriptionAction({
        endpoint: s.endpoint, p256dh: json.keys!.p256dh, auth: json.keys!.auth, user_agent: navigator.userAgent.slice(0, 500),
      });
      if (!r.ok) throw new Error(r.error);
      setSub(s);
      toast.success(t.settings.pushOn);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    if (!sub) return;
    setBusy(true);
    const r = await sendTestPushAction(sub.endpoint);
    setBusy(false);
    if (r.ok) return toast.success(t.settings.pushTestSent);
    if (r.error === "no_server_push") {
      // No server keys (demo/dev): at least check that this device can show a notification.
      return navigator.serviceWorker.ready.then((reg) => reg.showNotification(`🔔 ${t.appName}`, { body: t.settings.pushTestBody, icon: "/icons/icon-192.png" }));
    }
    if (r.error === "expired") {
      await sub.unsubscribe().catch(() => {});
      setSub(null);
      return toast.error(t.settings.pushExpired);
    }
    toast.error(r.error ?? t.common.error);
  }

  async function disable() {
    if (!sub) return;
    setBusy(true);
    await deletePushSubscriptionAction(sub.endpoint);
    await sub.unsubscribe();
    setSub(null);
    setBusy(false);
  }

  if (supported === null) return null;
  if (!supported) return <p className="text-sm text-muted-foreground">{t.settings.pushUnsupported}</p>;
  return sub ? (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm text-emerald-600">✓ {t.settings.pushOn}</span>
      <Button variant="outline" size="sm" onClick={disable} disabled={busy}>{t.settings.pushDisable}</Button>
      <Button variant="ghost" size="sm" onClick={test} disabled={busy}>
        {t.settings.pushTest}
      </Button>
      <p className="basis-full text-xs text-muted-foreground">{t.settings.pushBatteryHint}</p>
    </div>
  ) : (
    <Button onClick={enable} disabled={busy}>{t.settings.pushEnable}</Button>
  );
}
