import { router } from "expo-router";
import { Plus, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { normalizePersian } from "@/core/index.ts";
import { fa, useScreenData } from "~/lib/data";
import { t } from "~/lib/i18n";
import { loadPeople } from "~/lib/people";
import { PersonRow } from "~/person-row";
import { radius, space, useColors } from "~/theme";
import { Chip, Field, IconButton, Loading, Notice, Row, T } from "~/ui";

const FILTERS = {
  all: () => true,
  week: (d: number) => d <= 7,
  month: (d: number) => d <= 31,
} as const;

export default function Contacts() {
  const c = useColors();
  const { data, error, loading, reload } = useScreenData(() => loadPeople());
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<keyof typeof FILTERS>("all");

  const list = useMemo(() => {
    if (!data) return [];
    const s = normalizePersian(q.trim());
    return data.people.filter((p) => FILTERS[filter](p.next.daysUntil) && (!s || p.item.full_name.includes(s) || p.item.nickname?.includes(s)));
  }, [data, q, filter]);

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
      {!data ? (error ? <View style={{ padding: 16 }}><Notice text={error} /></View> : <Loading />) : (
        <FlatList
          data={list} keyExtractor={(p) => p.item.id}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl * 2 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.primary} />}
          // rows join into one rounded group, like the dashboard's lists
          renderItem={({ item: p, index }) => (
            <View style={{ backgroundColor: c.card, borderColor: c.border, borderLeftWidth: 1, borderRightWidth: 1, borderTopWidth: index === 0 ? 1 : 0, borderBottomWidth: index === list.length - 1 ? 1 : 0,
              borderTopLeftRadius: index === 0 ? radius + 6 : 0, borderTopRightRadius: index === 0 ? radius + 6 : 0,
              borderBottomLeftRadius: index === list.length - 1 ? radius + 6 : 0, borderBottomRightRadius: index === list.length - 1 ? radius + 6 : 0, overflow: "hidden" }}>
              <PersonRow first={index === 0} p={p} photo={p.item.avatar_path ? data.photos.get(p.item.avatar_path) : null} />
            </View>
          )}
          ListEmptyComponent={<T color={c.mutedText} style={{ textAlign: "center", paddingVertical: 40 }}>{t.contacts.empty}</T>}
        />
      )}
    </SafeAreaView>
  );
}
