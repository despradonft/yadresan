// Birthday reminders as local notifications: the website plans them (/api/phone/plan, same planner and wording as
// the server's scheduler), the phone keeps them, so they ring with no internet and no Google services.
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect } from "react";
import { Platform } from "react-native";
import { WEB_URL } from "./config";
import { supabase } from "./supabase";

type Notice = { id: number; at: string; title: string; body: string; url: string };
const CHANNEL = "reminders";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function api(method: "GET" | "DELETE") {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return null;
  const res = await fetch(`${WEB_URL}/api/phone/plan?platform=${Platform.OS}`, { method, headers: { Authorization: `Bearer ${data.session.access_token}` } });
  if (!res.ok) throw new Error(`plan ${res.status}`);
  return method === "GET" ? ((await res.json()) as { notices: Notice[] }) : null;
}

export async function notificationsAllowed() {
  if (Platform.OS === "web") return false;
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Asks once, then replaces every scheduled reminder with the current plan. Returns how many are set. */
export async function syncReminders(ask = false): Promise<number> {
  if (Platform.OS === "web") return 0;
  if (!(await notificationsAllowed())) {
    if (!ask || !(await Notifications.requestPermissionsAsync()).granted) return 0;
  }
  if (Platform.OS === "android") {
    // eslint-disable-next-line import/namespace -- AndroidImportance is re-exported with export *, which the rule cannot follow
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: "یادآوری تولدها", importance: Notifications.AndroidImportance.HIGH, lightColor: "#ce2854" });
  }
  const plan = await api("GET");
  if (!plan) return 0;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const now = Date.now();
  let n = 0;
  for (const x of plan.notices) {
    const date = new Date(x.at);
    if (date.getTime() <= now) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: String(x.id),
      content: { title: x.title, body: x.body, data: { url: x.url } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
    });
    n++;
  }
  return n;
}

/** Logging out: the phone stops ringing and the server goes back to emailing every reminder. */
export async function clearReminders() {
  if (Platform.OS === "web") return; // the web preview never schedules any
  await Notifications.cancelAllScheduledNotificationsAsync();
  await api("DELETE").catch(() => {});
}

/** Opens what a tapped reminder points at: a contact natively, anything else (card studio) on the website. */
export function openAppUrl(url: string) {
  const m = url.match(/^\/contacts\/([0-9a-f-]{36})/);
  if (m) router.push({ pathname: "/contact/[id]", params: { id: m[1] } });
  else if (url.startsWith("/calendar")) router.push("/calendar");
  else WebBrowser.openBrowserAsync(`${WEB_URL}${url}`);
}

let handled: string | null = null;
function openResponse(r: Notifications.NotificationResponse | null) {
  const url = r?.notification.request.content.data?.url;
  // the same tap is reported again after a reload or re-login: open it once
  if (typeof url !== "string" || handled === r!.notification.request.identifier + r!.notification.date) return;
  handled = r!.notification.request.identifier + r!.notification.date;
  openAppUrl(url);
}

/** Taps on a reminder: while the app runs, and the one that started it from closed. `ready`: signed in with the screens mounted. */
export function useNotificationRoutes(ready: boolean) {
  useEffect(() => {
    if (Platform.OS === "web" || !ready) return;
    openResponse(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(openResponse);
    return () => sub.remove();
  }, [ready]);
}
