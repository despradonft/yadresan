import { router, Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { MessageCircle, Pencil, Phone, Trash2 } from "lucide-react-native";
import { Alert, Linking, Platform, ScrollView, View } from "react-native";
import { ageAt, nextBirthday, whatsappLink } from "@/core/index.ts";
import { formatBirth } from "@/lib/format";
import * as contacts from "@/services/contacts.service";
import * as content from "@/services/content.service";
import { Avatar } from "~/avatar";
import { WEB_URL } from "~/lib/config";
import { daysText, fa, getProfile, jalaliText, today, useScreenData } from "~/lib/data";
import { t } from "~/lib/i18n";
import { syncReminders } from "~/lib/reminders";
import { supabase } from "~/lib/supabase";
import { useColors } from "~/theme";
import { Button, Card, Loading, Notice, Row, T } from "~/ui";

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

  function remove() {
    const go = async () => {
      await contacts.deleteContact(supabase, item.id);
      syncReminders().catch(() => {});
      router.back();
    };
    if (Platform.OS === "web") return void (confirm(t.common.confirmDelete) && go());
    Alert.alert(t.common.confirmDelete, item.full_name, [{ text: t.common.cancel, style: "cancel" }, { text: t.common.delete, style: "destructive", onPress: go }]);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} style={{ backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: item.full_name, headerRight: () => (
        <Button title={t.common.edit} variant="ghost" icon={<Pencil color={c.primary} size={16} />} onPress={() => router.push({ pathname: "/contact/edit", params: { id: item.id } })} />
      ) }} />
      <View style={{ alignItems: "center", gap: 6, paddingVertical: 8 }}>
        <Avatar seed={item.id} gender={item.gender} age={next.age} url={photo} size={96} ring={next.daysUntil === 0} />
        <T w="black" size={22}>{item.full_name}</T>
        <T color={c.mutedText}>{[item.nickname, t.relations[item.relation]].filter(Boolean).join(" · ")}</T>
      </View>

      <Card style={{ flexDirection: "row", padding: 0, gap: 0 }}>
        {[
          { l: t.contacts.nextBirthday, v: daysText(next.daysUntil), s: jalaliText(next.date) },
          { l: t.contacts.age, v: age != null ? fa(age) : t.common.none, s: next.age != null ? `${fa(next.age)} ${t.dashboard.turns}` : "" },
        ].map((x, i) => (
          <View key={x.l} style={{ flex: 1, padding: 14, borderStartWidth: i ? 1 : 0, borderColor: c.border }}>
            <T size={12} color={c.mutedText}>{x.l}</T>
            <T w="black" size={20}>{x.v}</T>
            {!!x.s && <T size={13} color={c.mutedText}>{x.s}</T>}
          </View>
        ))}
      </Card>

      <Card>
        <Row style={{ justifyContent: "space-between" }}>
          <T color={c.mutedText}>{t.contacts.birthDate}</T>
          <T w="medium">{formatBirth(item, "fa")} ({t.calendars[item.birth_calendar]})</T>
        </Row>
        {phone && (
          <Row style={{ gap: 8, flexWrap: "wrap" }}>
            <Button style={{ flex: 1 }} variant="outline" title={t.contacts.phone} icon={<Phone color={c.text} size={16} />} onPress={() => Linking.openURL(`tel:${phone}`)} />
            <Button style={{ flex: 1 }} variant="outline" title="واتساپ" icon={<MessageCircle color={c.text} size={16} />} onPress={() => Linking.openURL(whatsappLink(phone, ""))} />
          </Row>
        )}
      </Card>

      {!!item.gift_ideas && <Card><T w="bold">{t.contacts.giftIdeas}</T><T>{item.gift_ideas}</T></Card>}
      {!!item.notes && <Card><T w="bold">{t.contacts.notes}</T><T>{item.notes}</T></Card>}

      <Button title={t.dashboard.makeCard} onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/cards?contact=${item.id}`)} />
      <Button title={t.common.delete} variant="ghost" icon={<Trash2 color={c.danger} size={16} />} onPress={remove} style={{ marginTop: 8 }} />
    </ScrollView>
  );
}
