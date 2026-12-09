import type { CapacitorConfig } from "@capacitor/cli";

// The APK is a native shell around the live site (the app needs its server: auth, server actions).
// Defaults to the production domain; set CAP_SERVER_URL to point a test build elsewhere.
const url = process.env.CAP_SERVER_URL ?? "https://yadresan.ir";

const config: CapacitorConfig = {
  appId: "ir.yadresan.app", // from yadresan.ir; it can never change after the first Bazaar upload
  appName: "یادرسان",
  webDir: "mobile-shell",
  server: { url, cleartext: false, errorPath: "index.html" },
  android: { allowMixedContent: false },
  // reminders are local notifications (src/components/pwa/phone-reminders.tsx); icon from scripts/make-icons.mjs
  plugins: {
    LocalNotifications: { smallIcon: "ic_stat_notify", iconColor: "#ce2854" },
    // background check-in every ~12h (mobile-shell/runners/heartbeat.js): while it keeps coming, the server trusts the
    // phone's own alarms; when it stops, reminders go by email
    BackgroundRunner: { label: "ir.yadresan.app.heartbeat", src: "runners/heartbeat.js", event: "heartbeat", repeat: true, interval: 720, autoStart: true },
  },
};

export default config;
