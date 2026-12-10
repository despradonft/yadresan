import * as WebBrowser from "expo-web-browser";
import { Bell, Heart, Images, LogOut, MessageSquareText, SlidersHorizontal, Upload, UserRound } from "lucide-react-native";
import { useState } from "react";
import { Platform, View } from "react-native";
import * as settings from "@/services/settings.service";
import { WEB_URL } from "~/lib/config";
import { fa, forgetProfile, getProfile, useScreenData } from "~/lib/data";
import { t } from "~/lib/i18n";
import { clearReminders, notificationsAllowed, syncReminders } from "~/lib/reminders";
import { useSession } from "~/lib/session";
import { supabase } from "~/lib/supabase";
import { space, useColors } from "~/theme";
import { Button, Card, Field, Group, ListRow, Loading, Notice, Row, Screen, SectionTitle, T } from "~/ui";

// Not rebuilt natively yet: these open the website, signed in with the same account there.
const WEB_PAGES = [
  { path: "/cards", label: t.nav.cards, icon: Images },
  { path: "/walls", label: t.nav.walls, icon: Heart },
  { path: "/templates", label: t.nav.templates, icon: MessageSquareText },
  { path: "/contacts/import", label: t.contacts.import, icon: Upload },
  { path: "/settings", label: `${t.nav.settings} (${t.common.all})`, icon: SlidersHorizontal },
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
      await reload();
      setName(null);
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
    <Screen title={t.settings.title}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
          <T w="black" size={20} color={c.accentText}>{(shownName || session?.user.email || "؟").trim().charAt(0).toUpperCase()}</T>
        </View>
        <View style={{ flex: 1 }}>
          <T w="bold" size={16} numberOfLines={1}>{shownName || t.settings.profile}</T>
          <T size={13} color={c.mutedText} numberOfLines={1} style={{ writingDirection: "ltr", textAlign: "right" }}>{session?.user.email}</T>
        </View>
      </Card>

      <View style={{ gap: space.sm }}>
        <SectionTitle>{t.settings.profile}</SectionTitle>
        <Card>
          <Field icon={UserRound} label={t.settings.displayName} value={shownName} onChangeText={setName} maxLength={100} />
          <Button title={t.common.save} variant="secondary" loading={busy === "name"} disabled={shownName.trim() === (data.profile.display_name ?? "")} onPress={saveName} />
        </Card>
      </View>

      {Platform.OS !== "web" && (
        <View style={{ gap: space.sm }}>
          <SectionTitle>یادآوری روی گوشی</SectionTitle>
          <Card>
            <Row>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: data.allowed ? c.ok : c.mutedText }} />
              <T w="bold" style={{ flex: 1 }}>{data.allowed ? t.common.enabled : t.dashboard.notifyOff}</T>
            </Row>
            <T size={13} color={c.mutedText}>یادآوری‌ها روی خود گوشی ذخیره می‌شوند و بدون اینترنت هم سر وقت می‌آیند.</T>
            <Button title={data.allowed ? "به‌روزرسانی یادآوری‌ها" : t.dashboard.notifyTurnOn} icon={Bell} variant={data.allowed ? "secondary" : "primary"} loading={busy === "sync"} onPress={sync} />
          </Card>
        </View>
      )}
      <Notice text={msg?.text} tone={msg?.tone} />

      <View style={{ gap: space.sm }}>
        <SectionTitle>{`در وب‌سایت ${t.appName}`}</SectionTitle>
        <Group>
          {WEB_PAGES.map((p, i) => <ListRow key={p.path} first={i === 0} icon={p.icon} label={p.label} external onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}${p.path}`)} />)}
        </Group>
      </View>

      <Group>
        <ListRow first icon={LogOut} label={t.nav.logout} tone="danger" onPress={async () => {
          await clearReminders();
          forgetProfile();
          await supabase.auth.signOut();
        }} />
      </Group>
    </Screen>
  );
}
