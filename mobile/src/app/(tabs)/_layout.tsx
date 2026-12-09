import { Tabs } from "expo-router";
import { CalendarDays, House, Settings, Users, type LucideIcon } from "lucide-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "~/lib/i18n";
import { font, useColors } from "~/theme";

/** Icon in a soft pill when its tab is open, so the current place reads at a glance. */
function TabIcon({ icon: Icon, color, focused }: { icon: LucideIcon; color: string; focused: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: focused ? c.accent : "transparent" }}>
      <Icon color={focused ? c.accentText : color} size={21} strokeWidth={focused ? 2.3 : 1.9} />
    </View>
  );
}

const TABS = [
  { name: "index", title: t.nav.dashboard, icon: House },
  { name: "contacts", title: t.nav.contacts, icon: Users },
  { name: "calendar", title: t.nav.calendar, icon: CalendarDays },
  { name: "settings", title: t.nav.settings, icon: Settings },
] as const;

export default function TabsLayout() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: c.text, tabBarInactiveTintColor: c.mutedText,
      tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border, height: 76 + insets.bottom, paddingTop: 8, paddingBottom: 10 + insets.bottom },
      tabBarLabelStyle: { fontFamily: font.medium, fontSize: 11, lineHeight: 20, marginTop: 0 },
      tabBarItemStyle: { gap: 2, height: 58 },
    }}>
      {TABS.map((x) => (
        <Tabs.Screen key={x.name} name={x.name} options={{ title: x.title, tabBarIcon: ({ color, focused }) => <TabIcon icon={x.icon} color={String(color)} focused={focused} /> }} />
      ))}
    </Tabs>
  );
}
