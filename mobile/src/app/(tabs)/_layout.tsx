import { Tabs } from "expo-router";
import { CalendarDays, House, Settings, Users } from "lucide-react-native";
import { t } from "~/lib/i18n";
import { font, useColors } from "~/theme";

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: c.primary, tabBarInactiveTintColor: c.mutedText,
      tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border }, tabBarLabelStyle: { fontFamily: font.medium, fontSize: 11 },
    }}>
      <Tabs.Screen name="index" options={{ title: t.nav.dashboard, tabBarIcon: ({ color, size }) => <House color={color} size={size} /> }} />
      <Tabs.Screen name="contacts" options={{ title: t.nav.contacts, tabBarIcon: ({ color, size }) => <Users color={color} size={size} /> }} />
      <Tabs.Screen name="calendar" options={{ title: t.nav.calendar, tabBarIcon: ({ color, size }) => <CalendarDays color={color} size={size} /> }} />
      <Tabs.Screen name="settings" options={{ title: t.nav.settings, tabBarIcon: ({ color, size }) => <Settings color={color} size={size} /> }} />
    </Tabs>
  );
}
