import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Avatar } from "./avatar";
import { daysText, fa, jalaliText } from "./lib/data";
import { t } from "./lib/i18n";
import type { Person } from "./lib/people";
import { space, useColors } from "./theme";
import { Pill, T } from "./ui";

/** One person in a grouped list: face, name, date and age, days left. */
export function PersonRow({ p, photo, first }: { p: Person; photo?: string | null; first?: boolean }) {
  const c = useColors();
  const { item, next } = p;
  const d = next.daysUntil;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${item.full_name}، ${jalaliText(next.date)}، ${daysText(d)}`} onPress={() => router.push({ pathname: "/contact/[id]", params: { id: item.id } })}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 68, paddingHorizontal: space.lg, backgroundColor: pressed ? c.muted : "transparent", borderTopWidth: first ? 0 : 1, borderColor: c.border })}>
      <Avatar seed={item.id} gender={item.gender} age={next.age} url={photo} size={44} ring={d === 0} />
      <View style={{ flex: 1, gap: 1 }}>
        <T w="bold" size={15} numberOfLines={1}>{item.nickname || item.full_name}</T>
        <T size={13} color={c.mutedText} numberOfLines={1}>
          {jalaliText(next.date)}{next.age != null ? `، ${fa(next.age)} ${t.dashboard.turns}` : ""}
        </T>
      </View>
      <Pill text={daysText(d)} tone={d === 0 ? "celebrate" : d <= 7 ? "accent" : "muted"} />
    </Pressable>
  );
}
