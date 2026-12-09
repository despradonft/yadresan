import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Avatar } from "./avatar";
import { daysText, fa, jalaliText } from "./lib/data";
import { t } from "./lib/i18n";
import type { Person } from "./lib/people";
import { useColors } from "./theme";
import { T } from "./ui";

export function PersonRow({ p, photo, big }: { p: Person; photo?: string | null; big?: boolean }) {
  const c = useColors();
  const { item, next } = p;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/contact/[id]", params: { id: item.id } })}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}>
      <Avatar seed={item.id} gender={item.gender} age={next.age} url={photo} size={big ? 56 : 44} ring={next.daysUntil === 0} />
      <View style={{ flex: 1 }}>
        <T w="bold" size={big ? 18 : 15} numberOfLines={1}>{item.nickname || item.full_name}</T>
        <T size={13} color={c.mutedText}>
          {jalaliText(next.date)}{next.age != null ? ` · ${fa(next.age)} ${t.dashboard.turns}` : ""}
        </T>
      </View>
      <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: next.daysUntil === 0 ? c.celebrate : next.daysUntil <= 7 ? c.accent : c.muted }}>
        <T w="bold" size={12} color={next.daysUntil === 0 ? c.celebrateText : next.daysUntil <= 7 ? c.accentText : c.mutedText}>{daysText(next.daysUntil)}</T>
      </View>
    </Pressable>
  );
}
