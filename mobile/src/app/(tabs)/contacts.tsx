import { router } from "expo-router";
import { Plus, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { normalizePersian } from "@/core/index.ts";
import { useScreenData } from "~/lib/data";
import { t } from "~/lib/i18n";
import { loadPeople } from "~/lib/people";
import { PersonRow } from "~/person-row";
import { font, radius, useColors } from "~/theme";
import { Chip, Loading, Notice, Row, T } from "~/ui";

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
      <View style={{ padding: 16, paddingBottom: 8, gap: 12 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <T w="black" size={24}>{t.contacts.title}</T>
          <Pressable accessibilityRole="button" accessibilityLabel={t.contacts.new} onPress={() => router.push("/contact/edit")}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
            <Plus color={c.primaryText} size={22} />
          </Pressable>
        </Row>
        <View style={{ justifyContent: "center" }}>
          <TextInput value={q} onChangeText={setQ} placeholder={t.common.search} placeholderTextColor={c.mutedText} accessibilityLabel={t.common.search}
            style={{ minHeight: 44, borderRadius: radius, borderWidth: 1, borderColor: c.input, backgroundColor: c.card, color: c.text, paddingStart: 40, paddingEnd: 12, fontFamily: font.regular, fontSize: 15, writingDirection: "rtl" }} />
          <View style={{ position: "absolute", start: 12 }} pointerEvents="none"><Search color={c.mutedText} size={18} /></View>
        </View>
        <Row style={{ gap: 8 }}>
          {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((k) => <Chip key={k} label={t.contacts.filters[k]} on={filter === k} onPress={() => setFilter(k)} />)}
        </Row>
      </View>
      {!data ? (error ? <View style={{ padding: 16 }}><Notice text={error} /></View> : <Loading />) : (
        <FlatList
          data={list} keyExtractor={(p) => p.item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.primary} />}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: c.border }} />}
          renderItem={({ item: p }) => <PersonRow p={p} photo={p.item.avatar_path ? data.photos.get(p.item.avatar_path) : null} />}
          ListEmptyComponent={<T color={c.mutedText} style={{ textAlign: "center", paddingVertical: 40 }}>{t.contacts.empty}</T>}
        />
      )}
    </SafeAreaView>
  );
}
