import { Link, router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { BellRing, Cake, CalendarHeart, ImagePlus, Plus, UserPlus } from "lucide-react-native";
import { Platform, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { occasionsAhead } from "@/core/index.ts";
import { Avatar } from "~/avatar";
import { WEB_URL } from "~/lib/config";
import { fa, jalaliText, useScreenData, weekday } from "~/lib/data";
import { t } from "~/lib/i18n";
import { loadPeople } from "~/lib/people";
import { notificationsAllowed, syncReminders } from "~/lib/reminders";
import { PersonRow } from "~/person-row";
import { radius, space, useColors } from "~/theme";
import { Button, Card, Group, IconButton, Notice, Skeleton, Pill, SectionTitle, T } from "~/ui";

export default function Dashboard() {
  const c = useColors();
  const { data, error, pulling, refresh, reload } = useScreenData(async () => {
    const d = await loadPeople();
    // general days only: relation/job days show on the contact they belong to
    const occasions = occasionsAhead(d.from, 30).filter((x) => !x.occasion.personal && !x.occasion.for).slice(0, 4);
    return { ...d, occasions, notify: Platform.OS === "web" || (await notificationsAllowed()) };
  });
  if (!data) return error ? <View style={{ padding: 24, gap: 12 }}><Notice text={error} /><Button title="تلاش دوباره" variant="outline" onPress={reload} /></View> : <Skeleton />;

  const { profile, from, people, photos, occasions, notify } = data;
  const next = people[0];
  const sameDay = next ? people.filter((p) => p.next.daysUntil === next.next.daysUntil) : [];
  const rest = people.slice(sameDay.length, sameDay.length + 6);
  const party = next?.next.daysUntil === 0;
  const stats = [
    { v: people.length, l: t.dashboard.total },
    { v: people.filter((p) => p.next.daysUntil <= 7).length, l: t.contacts.filters.week },
    { v: people.filter((p) => p.next.daysUntil <= 30).length, l: t.dashboard.next30 },
  ];

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 2 }} refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={c.primary} />}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingTop: space.sm }}>
          <View style={{ flex: 1 }}>
            <T size={14} color={c.mutedText}>{weekday(from)}، {jalaliText(from, true)}</T>
            <T w="black" size={24} numberOfLines={1}>{profile.display_name ? `${t.dashboard.hello} ${profile.display_name}` : t.dashboard.title}</T>
          </View>
          <IconButton icon={Plus} label={t.contacts.new} onPress={() => router.push("/contact/edit")} />
        </View>

        {!notify && (
          <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
              <BellRing color={c.accentText} size={20} />
            </View>
            <View style={{ flex: 1 }}>
              <T w="bold">{t.dashboard.notifyOff}</T>
              <T size={13} color={c.mutedText}>{t.dashboard.notifyOffHint}</T>
            </View>
            <Button compact title={t.dashboard.notifyTurnOn} onPress={() => syncReminders(true).finally(reload)} />
          </Card>
        )}

        {!next ? (
          <Card style={{ alignItems: "center", paddingVertical: space.xxl, gap: space.md }}>
            <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
              <Cake color={c.accentText} size={30} />
            </View>
            <T w="bold" size={17} style={{ textAlign: "center" }}>{t.dashboard.noContacts}</T>
            <T size={14} color={c.mutedText} style={{ textAlign: "center" }}>{t.dashboard.noContactsLead}</T>
            <Button title={t.dashboard.addFirst} icon={UserPlus} onPress={() => router.push("/contact/edit")} style={{ alignSelf: "stretch" }} />
          </Card>
        ) : (
          <>
            <View style={{ gap: space.sm }}>
              <SectionTitle>{party ? t.dashboard.isToday : t.dashboard.nextUp}</SectionTitle>
              <Card style={[{ padding: 0, gap: 0, overflow: "hidden" }, party && { borderColor: c.celebrate, borderWidth: 2 }]}>
                {sameDay.map((p, i) => (
                  <View key={p.item.id} style={{ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderTopWidth: i ? 1 : 0, borderColor: c.border }}>
                    <Avatar seed={p.item.id} gender={p.item.gender} age={p.next.age} url={p.item.avatar_path ? photos.get(p.item.avatar_path) : null} size={60} ring={party} />
                    <View style={{ flex: 1 }}>
                      <Link href={{ pathname: "/contact/[id]", params: { id: p.item.id } }}>
                        <T w="black" size={19} numberOfLines={1}>{p.item.nickname || p.item.full_name}</T>
                      </Link>
                      <T size={13} color={c.mutedText}>{jalaliText(p.next.date)}{p.next.age != null ? `، ${fa(p.next.age)} ${t.dashboard.turns}` : ""}</T>
                    </View>
                    {party ? (
                      // the card already says "today": each person gets their own greeting card instead of a second cake
                      <Button compact variant="secondary" icon={ImagePlus} title="کارت" accessibilityLabel={`${t.dashboard.makeCard} ${p.item.full_name}`}
                        onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/cards?contact=${p.item.id}`)} />
                    ) : (
                      // the countdown, large: the one number this screen exists for
                      <View style={{ minWidth: 64, height: 64, paddingHorizontal: 8, borderRadius: radius, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
                        <T w="black" size={24} color={c.accentText} style={{ lineHeight: 28 }}>{fa(p.next.daysUntil)}</T>
                        <T w="medium" size={11} color={c.accentText} style={{ lineHeight: 14 }}>{t.common.days}</T>
                      </View>
                    )}
                  </View>
                ))}
              </Card>
            </View>

            <View style={{ flexDirection: "row", gap: space.sm }}>
              {stats.map((s) => (
                <Card key={s.l} flat style={{ flex: 1, padding: space.md, gap: 0, alignItems: "flex-start" }}>
                  <T w="black" size={22}>{fa(s.v)}</T>
                  <T size={12} color={c.mutedText} numberOfLines={1}>{s.l}</T>
                </Card>
              ))}
            </View>

            {rest.length > 0 && (
              <View style={{ gap: space.sm }}>
                <SectionTitle action={<Link href="/contacts"><T w="bold" size={13} color={c.primary}>{t.dashboard.seeAll}</T></Link>}>{t.dashboard.upcoming}</SectionTitle>
                <Group>
                  {rest.map((p, i) => <PersonRow key={p.item.id} first={i === 0} p={p} photo={p.item.avatar_path ? photos.get(p.item.avatar_path) : null} />)}
                </Group>
              </View>
            )}
          </>
        )}

        {occasions.length > 0 && (
          <View style={{ gap: space.sm }}>
            <SectionTitle>{t.dashboard.occasions}</SectionTitle>
            <Group>
              {occasions.map((o, i) => (
                <View key={o.occasion.key + o.daysUntil} style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 54, paddingHorizontal: space.lg, borderTopWidth: i ? 1 : 0, borderColor: c.border }}>
                  <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
                    <CalendarHeart size={17} color={c.accentText} />
                  </View>
                  <T w="medium" style={{ flex: 1 }} numberOfLines={1}>{o.occasion.fa}</T>
                  <Pill text={o.daysUntil === 0 ? t.common.today : jalaliText(o.date)} tone={o.daysUntil === 0 ? "celebrate" : "muted"} />
                </View>
              ))}
            </Group>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
