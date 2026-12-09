import { Link, router } from "expo-router";
import { Cake, UserPlus } from "lucide-react-native";
import { Platform, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { occasionsAhead } from "@/core/index.ts";
import { fa, jalaliText, useScreenData, weekday } from "~/lib/data";
import { notificationsAllowed, syncReminders } from "~/lib/reminders";
import { t } from "~/lib/i18n";
import { loadPeople } from "~/lib/people";
import { PersonRow } from "~/person-row";
import { useColors } from "~/theme";
import { Button, Card, Loading, Notice, Row, T } from "~/ui";

export default function Dashboard() {
  const c = useColors();
  const { data, error, loading, reload } = useScreenData(async () => {
    const d = await loadPeople();
    // general days only: relation/job days show on the contact they belong to
    const occasions = occasionsAhead(d.from, 30).filter((x) => !x.occasion.personal && !x.occasion.for).slice(0, 4);
    return { ...d, occasions, notify: Platform.OS === "web" || (await notificationsAllowed()) };
  });
  if (!data) return error ? <View style={{ padding: 24 }}><Notice text={error} /><Button title="↻" variant="outline" onPress={reload} /></View> : <Loading />;

  const { profile, from, people, photos, occasions, notify } = data;
  const next = people[0];
  const sameDay = next ? people.filter((p) => p.next.daysUntil === next.next.daysUntil) : [];
  const rest = people.slice(sameDay.length, sameDay.length + 8);
  const month = people.filter((p) => p.next.daysUntil <= 30).length;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.primary} />}>
        <View>
          <T w="black" size={24}>{profile.display_name ? `${t.dashboard.hello} ${profile.display_name}` : t.dashboard.title}</T>
          <T color={c.mutedText}>{weekday(from)}، {jalaliText(from, true)}</T>
        </View>

        {!notify && (
          <Card style={{ borderColor: c.primary }}>
            <T w="bold">{t.dashboard.notifyOff}</T>
            <T size={13} color={c.mutedText}>{t.dashboard.notifyOffHint}</T>
            <Button title={t.dashboard.notifyTurnOn} onPress={() => syncReminders(true).finally(reload)} />
          </Card>
        )}

        <Card style={{ flexDirection: "row", padding: 0, gap: 0 }}>
          {[{ v: people.length, l: t.dashboard.total }, { v: month, l: t.dashboard.next30 }, { v: people.filter((p) => p.next.daysUntil <= 7).length, l: t.contacts.filters.week }].map((s, i) => (
            <View key={s.l} style={{ flex: 1, padding: 12, borderStartWidth: i ? 1 : 0, borderColor: c.border }}>
              <T w="black" size={20}>{fa(s.v)}</T>
              <T size={12} color={c.mutedText}>{s.l}</T>
            </View>
          ))}
        </Card>

        {!next ? (
          <Card style={{ alignItems: "center", paddingVertical: 28 }}>
            <Cake color={c.primary} size={40} />
            <T w="bold" style={{ textAlign: "center" }}>{t.dashboard.noContacts}</T>
            <Button title={t.dashboard.addFirst} icon={<UserPlus color={c.primaryText} size={18} />} onPress={() => router.push("/contact/edit")} />
          </Card>
        ) : (
          <>
            <Card style={next.next.daysUntil === 0 ? { borderColor: c.celebrate, borderWidth: 2 } : undefined}>
              <T w="medium" size={13} color={c.mutedText}>{next.next.daysUntil === 0 ? t.dashboard.isToday : t.dashboard.nextUp}</T>
              {sameDay.map((p) => (
                <PersonRow key={p.item.id} p={p} photo={p.item.avatar_path ? photos.get(p.item.avatar_path) : null} big />
              ))}
            </Card>

            {rest.length > 0 && (
              <Card style={{ gap: 2 }}>
                <Row style={{ justifyContent: "space-between" }}>
                  <T w="bold" size={16}>{t.dashboard.upcoming}</T>
                  <Link href="/contacts"><T color={c.primary} w="medium">{t.dashboard.seeAll}</T></Link>
                </Row>
                {rest.map((p) => <PersonRow key={p.item.id} p={p} photo={p.item.avatar_path ? photos.get(p.item.avatar_path) : null} />)}
              </Card>
            )}
          </>
        )}

        {occasions.length > 0 && (
          <Card style={{ gap: 8 }}>
            <T w="bold" size={16}>{t.dashboard.occasions}</T>
            {occasions.map((o) => (
              <Row key={o.occasion.key + o.daysUntil} style={{ justifyContent: "space-between" }}>
                <T style={{ flexShrink: 1 }}>{o.occasion.fa}</T>
                <T size={13} color={c.mutedText}>{o.daysUntil === 0 ? t.common.today : jalaliText(o.date)}</T>
              </Row>
            ))}
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
