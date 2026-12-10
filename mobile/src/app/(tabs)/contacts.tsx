import { router } from "expo-router";
import { Plus, Search, SearchX } from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl, SectionList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { normalizePersian } from "@/core/index.ts";
import { fa, useScreenData } from "~/lib/data";
import { t } from "~/lib/i18n";
import { loadPeople } from "~/lib/people";
import { PersonRow } from "~/person-row";
import { radius, space, useColors } from "~/theme";
import { Chip, Field, IconButton, Notice, Skeleton, Row, SectionTitle, T } from "~/ui";

const FILTERS = {
  all: () => true,
  week: (d: number) => d <= 7,
  month: (d: number) => d <= 31,
} as const;

export default function Contacts() {
  const c = useColors();
  const { data, error, pulling, refresh } = useScreenData(() => loadPeople());
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<keyof typeof FILTERS>("all");

  const list = useMemo(() => {
    if (!data) return [];
    const s = normalizePersian(q.trim()).toLowerCase();
    return data.people.filter((p) => FILTERS[filter](p.next.daysUntil) && (!s || p.item.full_name.toLowerCase().includes(s) || !!p.item.nickname?.toLowerCase().includes(s)));
  }, [data, q, filter]);
  // soonest first, split the way people think about it: this week, this month, later
  const sections = (["week", "month", "later"] as const)
    .map((k) => ({ key: k, title: t.contacts.groups[k], data: list.filter((p) => (k === "week" ? p.next.daysUntil <= 7 : k === "month" ? p.next.daysUntil > 7 && p.next.daysUntil <= 31 : p.next.daysUntil > 31)) }))
    .filter((x) => x.data.length);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md, gap: space.md }}>
        <Row style={{ justifyContent: "space-between" }}>
          <View>
            <T w="black" size={26}>{t.contacts.title}</T>
            {data && <T size={13} color={c.mutedText}>{fa(data.people.length)} {t.dashboard.total}</T>}
          </View>
          <IconButton icon={Plus} label={t.contacts.new} onPress={() => router.push("/contact/edit")} />
        </Row>
        <Field icon={Search} value={q} onChangeText={setQ} placeholder={t.common.search} accessibilityLabel={t.common.search} returnKeyType="search" />
        <Row style={{ gap: space.sm }}>
          {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((k) => <Chip key={k} label={t.contacts.filters[k]} on={filter === k} onPress={() => setFilter(k)} />)}
        </Row>
      </View>
      {!data ? (error ? <View style={{ padding: 16 }}><Notice text={error} /></View> : <Skeleton rows={7} inline />) : (
        <SectionList
          sections={sections} keyExtractor={(p) => p.item.id} stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl * 2 }}
          refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={c.primary} />}
          renderSectionHeader={({ section }) => <View style={{ paddingTop: space.lg, paddingBottom: space.sm }}><SectionTitle action={<T size={12} color={c.mutedText}>{fa(section.data.length)} نفر</T>}>{section.title}</SectionTitle></View>}
          // rows of a section join into one rounded group, like the dashboard's lists
          renderItem={({ item: p, index, section }) => {
            const first = index === 0, last = index === section.data.length - 1, r = radius + 6;
            return (
              <View style={{ backgroundColor: c.card, borderColor: c.border, borderLeftWidth: 1, borderRightWidth: 1, borderTopWidth: first ? 1 : 0, borderBottomWidth: last ? 1 : 0,
                borderTopLeftRadius: first ? r : 0, borderTopRightRadius: first ? r : 0, borderBottomLeftRadius: last ? r : 0, borderBottomRightRadius: last ? r : 0, overflow: "hidden" }}>
                <PersonRow first={first} p={p} photo={p.item.avatar_path ? data.photos.get(p.item.avatar_path) : null} />
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={{ alignItems: "center", gap: space.sm, paddingVertical: 56 }}>
              <SearchX color={c.mutedText} size={32} />
              <T color={c.mutedText}>{t.contacts.empty}</T>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
