import { router, Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Cake, Gift, ImagePlus, MessageCircle, NotebookPen, Pencil, Phone, Trash2, type LucideIcon } from "lucide-react-native";
import { Alert, Linking, Platform, Pressable, ScrollView, View } from "react-native";
import { ageAt, formatIranMobile, nextBirthday, whatsappLink } from "@/core/index.ts";
import { formatBirth } from "@/lib/format";
import * as contacts from "@/services/contacts.service";
import * as content from "@/services/content.service";
import { Avatar } from "~/avatar";
import { WEB_URL } from "~/lib/config";
import { daysText, fa, getProfile, jalaliText, today, useScreenData } from "~/lib/data";
import { t } from "~/lib/i18n";
import { syncReminders } from "~/lib/reminders";
import { supabase } from "~/lib/supabase";
import { radius, space, useColors, useElevation } from "~/theme";
import { Button, Card, Group, Loading, Notice, Pill, SectionTitle, T } from "~/ui";

export default function ContactScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading } = useScreenData(async () => {
    const [profile, item] = await Promise.all([getProfile(), contacts.getContact(supabase, id)]);
    if (!item) return null;
    const from = today(profile.timezone);
    const birth = contacts.toBirthDate(item);
    const photo = item.avatar_path ? (await content.signedAvatarUrls(supabase, [item.avatar_path])).get(item.avatar_path) : null;
    return { item, next: nextBirthday(birth, from), age: ageAt(birth, from), photo };
  });
  if (error) return <View style={{ padding: 24 }}><Notice text={error} /></View>;
  if (!data && loading) return <Loading />;
  if (!data) return <View style={{ padding: 24 }}><T>{t.contacts.empty}</T></View>;

  const { item, next, age, photo } = data;
  const phone = item.phone;
  const party = next.daysUntil === 0;

  function remove() {
    const go = async () => {
      await contacts.deleteContact(supabase, item.id);
      syncReminders().catch(() => {});
      router.back();
    };
    if (Platform.OS === "web") return void (confirm(t.common.confirmDelete) && go());
    Alert.alert(t.common.confirmDelete, item.full_name, [{ text: t.common.cancel, style: "cancel" }, { text: t.common.delete, style: "destructive", onPress: go }]);
  }

  const actions: { icon: LucideIcon; label: string; onPress: () => void }[] = [
    ...(phone ? [
      { icon: Phone, label: t.contacts.phone, onPress: () => Linking.openURL(`tel:${phone}`) },
      { icon: MessageCircle, label: "واتساپ", onPress: () => Linking.openURL(whatsappLink(phone, "")) },
    ] : []),
    { icon: ImagePlus, label: t.dashboard.makeCard, onPress: () => WebBrowser.openBrowserAsync(`${WEB_URL}/cards?contact=${item.id}`) },
  ];

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 2 }} style={{ backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: "", headerRight: () => (
        <Button compact variant="ghost" icon={Pencil} title={t.common.edit} onPress={() => router.push({ pathname: "/contact/edit", params: { id: item.id } })} />
      ) }} />

      <View style={{ alignItems: "center", gap: space.sm }}>
        <Avatar seed={item.id} gender={item.gender} age={next.age} url={photo} size={104} ring={party} />
        <View style={{ alignItems: "center" }}>
          <T w="black" size={24} style={{ textAlign: "center" }}>{item.full_name}</T>
          <T size={14} color={c.mutedText}>{[item.nickname, t.relations[item.relation]].filter(Boolean).join("، ")}</T>
        </View>
      </View>

      <Card style={[{ flexDirection: "row", alignItems: "center", gap: space.lg }, party && { borderColor: c.celebrate, borderWidth: 2 }]}>
        <View style={{ width: 64, height: 64, borderRadius: radius, backgroundColor: party ? c.celebrate : c.accent, alignItems: "center", justifyContent: "center" }}>
          {party ? <Cake color={c.celebrateText} size={28} /> : <>
            <T w="black" size={24} color={c.accentText} style={{ lineHeight: 28 }}>{fa(next.daysUntil)}</T>
            <T w="medium" size={11} color={c.accentText} style={{ lineHeight: 14 }}>{t.common.days}</T>
          </>}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={13} color={c.mutedText}>{t.contacts.nextBirthday}</T>
          <T w="bold" size={17}>{party ? t.dashboard.isToday : jalaliText(next.date)}</T>
          {next.age != null && <T size={13} color={c.mutedText}>{fa(next.age)} {t.dashboard.turns}</T>}
        </View>
        {!party && <Pill text={daysText(next.daysUntil)} tone={next.daysUntil <= 7 ? "accent" : "muted"} />}
      </Card>

      <View style={{ flexDirection: "row", gap: space.sm }}>
        {actions.map((a) => <ActionTile key={a.label} {...a} />)}
      </View>

      <View style={{ gap: space.sm }}>
        <SectionTitle>{t.contacts.basics}</SectionTitle>
        <Group>
          <InfoRow label={t.contacts.birthDate} value={`${formatBirth(item, "fa")} (${t.calendars[item.birth_calendar]})`} first />
          <InfoRow label={t.contacts.age} value={age != null ? `${fa(age)} سال` : t.common.none} />
          {phone && <InfoRow label={t.contacts.phone} value={fa(formatIranMobile(phone))} ltr />}
        </Group>
      </View>

      {!!item.gift_ideas && <NoteCard icon={Gift} title={t.contacts.giftIdeas} text={item.gift_ideas} />}
      {!!item.notes && <NoteCard icon={NotebookPen} title={t.contacts.notes} text={item.notes} />}

      <Button title={t.common.delete} variant="danger" icon={Trash2} onPress={remove} />
    </ScrollView>
  );
}

function ActionTile({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const c = useColors();
  const lift = useElevation();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [{ flex: 1, minHeight: 84, borderRadius: radius + 6, borderWidth: 1, borderColor: c.border, backgroundColor: pressed ? c.muted : c.card, alignItems: "center", justifyContent: "center", gap: 6, padding: space.sm }, lift]}>
      <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
        <Icon color={c.accentText} size={18} />
      </View>
      <T w="medium" size={13} numberOfLines={1}>{label}</T>
    </Pressable>
  );
}

function InfoRow({ label, value, first, ltr }: { label: string; value: string; first?: boolean; ltr?: boolean }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md, minHeight: 52, paddingHorizontal: space.lg, borderTopWidth: first ? 0 : 1, borderColor: c.border }}>
      <T size={14} color={c.mutedText}>{label}</T>
      <T w="medium" size={14} style={ltr ? { writingDirection: "ltr" } : undefined}>{value}</T>
    </View>
  );
}

function NoteCard({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  const c = useColors();
  return (
    <Card style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Icon color={c.primary} size={18} />
        <T w="bold">{title}</T>
      </View>
      <T color={c.text}>{text}</T>
    </Card>
  );
}
