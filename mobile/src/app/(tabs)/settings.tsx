import * as WebBrowser from "expo-web-browser";
import { Bell, ExternalLink, LogOut } from "lucide-react-native";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import * as settings from "@/services/settings.service";
import { WEB_URL } from "~/lib/config";
import { fa, forgetProfile, getProfile, useScreenData } from "~/lib/data";
import { t } from "~/lib/i18n";
import { clearReminders, notificationsAllowed, syncReminders } from "~/lib/reminders";
import { useSession } from "~/lib/session";
import { supabase } from "~/lib/supabase";
import { useColors } from "~/theme";
import { Button, Card, Field, Loading, Notice, Row, T } from "~/ui";

// Not rebuilt natively yet: these open the website, signed in with the same account there.
const WEB_PAGES = [
  { path: "/cards", label: t.nav.cards },
  { path: "/walls", label: t.nav.walls },
  { path: "/templates", label: t.nav.templates },
  { path: "/contacts/import", label: t.contacts.import },
  { path: "/settings", label: `${t.nav.settings} (${t.common.all})` },
];

export default function Settings() {
  const c = useColors();
  const { session } = useSession();
  const { data, reload } = useScreenData(async () => ({ profile: await getProfile(true), allowed: await notificationsAllowed() }));
  const [name, setName] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [busy, setBusy] = useState<"name" | "sync" | null>(null);
  if (!data) return <Loading />;
  const shownName = name ?? data.profile.display_name ?? "";

  async function saveName() {
    setBusy("name"); setMsg(null);
    try {
      await settings.updateProfile(supabase, data!.profile.id, { display_name: shownName.trim().slice(0, 100) || null });
      forgetProfile();
      setMsg({ text: t.common.saved, tone: "ok" });
    } catch { setMsg({ text: t.common.error, tone: "error" }); } finally { setBusy(null); }
  }

  async function sync() {
    setBusy("sync"); setMsg(null);
    try {
      const n = await syncReminders(true);
      setMsg(n || (await notificationsAllowed()) ? { text: `${fa(n)} یادآوری روی این گوشی تنظیم شد.`, tone: "ok" } : { text: t.dashboard.notifyOffHint, tone: "error" });
      reload();
    } catch { setMsg({ text: t.common.error, tone: "error" }); } finally { setBusy(null); }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ padding: 16, paddingTop: 56, gap: 14 }}>
        <T w="black" size={24}>{t.settings.title}</T>
        <Card>
          <T w="bold" size={16}>{t.settings.profile}</T>
          <T size={13} color={c.mutedText}>{session?.user.email}</T>
          <Field label={t.settings.displayName} value={shownName} onChangeText={setName} maxLength={100} />
          <Button title={t.common.save} variant="outline" loading={busy === "name"} onPress={saveName} />
        </Card>

        {Platform.OS !== "web" && (
          <Card>
            <Row><Bell color={data.allowed ? c.ok : c.mutedText} size={18} /><T w="bold" size={16}>{data.allowed ? t.common.enabled : t.dashboard.notifyOff}</T></Row>
            <T size={13} color={c.mutedText}>یادآوری‌ها روی خود گوشی ذخیره می‌شوند و بدون اینترنت هم سر وقت می‌آیند.</T>
            <Button title={data.allowed ? "به‌روزرسانی یادآوری‌ها" : t.dashboard.notifyTurnOn} loading={busy === "sync"} onPress={sync} />
          </Card>
        )}
        <Notice text={msg?.text} tone={msg?.tone} />

        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {WEB_PAGES.map((p, i) => (
            <Pressable key={p.path} accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}${p.path}`)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48, borderTopWidth: i ? 1 : 0, borderColor: c.border, opacity: pressed ? 0.6 : 1 })}>
              <T>{p.label}</T>
              <ExternalLink color={c.mutedText} size={16} />
            </Pressable>
          ))}
        </Card>

        <Button title={t.nav.logout} variant="ghost" icon={<LogOut color={c.danger} size={18} />} onPress={async () => {
          await clearReminders();
          forgetProfile();
          await supabase.auth.signOut();
        }} />
      </View>
    </View>
  );
}
