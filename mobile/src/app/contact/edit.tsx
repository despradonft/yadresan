import { router, Stack, useLocalSearchParams } from "expo-router";
import { Gift, NotebookPen, Phone, UserRound } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { gregorianToJalali, normalizeIranMobile } from "@/core/index.ts";
import { maxDayOf } from "@/lib/format";
import * as contacts from "@/services/contacts.service";
import { GENDERS, RELATIONS, type CalendarType, type ContactInput, type Gender, type Relation } from "@/types/domain";
import { fa, getProfile, today } from "~/lib/data";
import { t } from "~/lib/i18n";
import { syncReminders } from "~/lib/reminders";
import { supabase } from "~/lib/supabase";
import { radius, space, useColors } from "~/theme";
import { Button, Card, Chip, Field, Loading, Notice, Row, SectionTitle, Segmented, T } from "~/ui";

const latin = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const orNull = (s: string) => s.trim() || null;

type Form = { full_name: string; nickname: string; gender: Gender; relation: Relation; birth_calendar: CalendarType; year: string; month: number; day: string; phone: string; gift_ideas: string; notes: string };

export default function EditContact() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => x && { ...x, [k]: v });

  useEffect(() => {
    (async () => {
      if (id) {
        const x = await contacts.getContact(supabase, id);
        if (x) return setF({
          full_name: x.full_name, nickname: x.nickname ?? "", gender: x.gender, relation: x.relation, birth_calendar: x.birth_calendar,
          year: x.birth_year ? String(x.birth_year) : "", month: x.birth_month, day: String(x.birth_day), phone: x.phone ?? "", gift_ideas: x.gift_ideas ?? "", notes: x.notes ?? "",
        });
      }
      const p = await getProfile();
      // a new contact starts on today's month, in the user's usual calendar
      const now = today(p.timezone);
      setF({ full_name: "", nickname: "", gender: "unspecified", relation: "friend", birth_calendar: p.default_calendar, year: "", month: p.default_calendar === "jalali" ? gregorianToJalali(now).m : now.m, day: "", phone: "", gift_ideas: "", notes: "" });
    })().catch(() => setErr(t.common.error));
  }, [id]);

  if (!f) return err ? <View style={{ padding: 20 }}><Notice text={err} /></View> : <Loading />;
  const months = f.birth_calendar === "jalali" ? t.jalaliMonths : t.gregorianMonths;

  async function save() {
    if (!f) return;
    setErr(null);
    const day = Number(latin(f.day)), year = f.year.trim() ? Number(latin(f.year)) : null;
    const phoneRaw = latin(f.phone).replace(/[\s\-()]/g, "");
    const phone = phoneRaw ? normalizeIranMobile(phoneRaw) ?? phoneRaw : null;
    if (!f.full_name.trim()) return setErr(`${t.contacts.fullName}؟`);
    if (!Number.isInteger(day) || day < 1 || day > maxDayOf(f.birth_calendar, f.month) || (year !== null && !Number.isInteger(year))) return setErr(t.contacts.invalidDate);
    if (phone && !/^\+?[0-9]{6,15}$/.test(phone)) return setErr(t.contacts.phone);
    const input: Partial<ContactInput> = {
      full_name: f.full_name.trim().slice(0, 120), nickname: orNull(f.nickname)?.slice(0, 60) ?? null, gender: f.gender, relation: f.relation,
      birth_calendar: f.birth_calendar, birth_year: year, birth_month: f.month, birth_day: day, phone,
      gift_ideas: orNull(f.gift_ideas), notes: orNull(f.notes),
    };
    setBusy(true);
    try {
      // updating sends only the fields this form edits; email, telegram, tone and job stay as set on the website
      const saved = id ? await contacts.updateContact(supabase, id, input) : await contacts.createContact(supabase, { email: null, telegram_username: null, telegram_chat_id: null, preferred_tone: null, occupation: null, ...input } as ContactInput);
      syncReminders().catch(() => {});
      if (id) router.back();
      else router.replace({ pathname: "/contact/[id]", params: { id: saved.id } });
    } catch (e) {
      setErr((e as Error).message === "invalid_birth_date" ? t.contacts.invalidDate : t.common.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: id ? t.common.edit : t.contacts.new }} />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 2 }} keyboardShouldPersistTaps="handled">
        <Section title={t.contacts.basics}>
          <Field icon={UserRound} label={t.contacts.fullName} value={f.full_name} onChangeText={(v) => set("full_name", v)} maxLength={120} autoFocus={!id} />
          <Field label={`${t.contacts.nickname} (${t.common.optional})`} value={f.nickname} onChangeText={(v) => set("nickname", v)} maxLength={60} />
          <Segmented value={f.gender} onChange={(g) => set("gender", g)} options={GENDERS.map((g) => ({ key: g, label: t.genders[g] }))} />
        </Section>

        <Section title={t.contacts.birthDate}>
          <Segmented value={f.birth_calendar} onChange={(k) => set("birth_calendar", k)} options={(["jalali", "gregorian"] as const).map((k) => ({ key: k, label: t.calendars[k] }))} />
          <Row style={{ alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}><Field label={t.contacts.day} value={f.day} onChangeText={(v) => set("day", v)} keyboardType="number-pad" maxLength={2} ltr placeholder={fa(14)} /></View>
            <View style={{ flex: 1.5 }}><Field label={`${t.contacts.year} (${t.common.optional})`} value={f.year} onChangeText={(v) => set("year", v)} keyboardType="number-pad" maxLength={4} ltr placeholder={f.birth_calendar === "jalali" ? fa(1370) : fa(1991)} /></View>
          </Row>
          <T w="medium" size={13} color={c.mutedText}>{t.contacts.month}</T>
          {/* three equal columns: the twelve months read as a calendar, not a cloud of chips */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 }}>
            {months.map((m, i) => {
              const on = f.month === i + 1;
              return (
                <View key={m} style={{ width: "33.333%", padding: 4 }}>
                  <Pressable onPress={() => set("month", i + 1)} accessibilityRole="button" accessibilityState={{ selected: on }}
                    style={({ pressed }) => ({ height: 44, borderRadius: radius - 2, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primary : pressed ? c.muted : c.field })}>
                    <T w={on ? "bold" : "medium"} size={14} color={on ? c.primaryText : c.text}>{m}</T>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </Section>

        <Section title={t.contacts.relation}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {RELATIONS.map((r) => <Chip key={r} label={t.relations[r]} on={f.relation === r} onPress={() => set("relation", r)} />)}
          </View>
        </Section>

        <Section title={t.contacts.contactInfo}>
          <Field icon={Phone} label={`${t.contacts.phone} (${t.common.optional})`} value={f.phone} onChangeText={(v) => set("phone", v)} keyboardType="phone-pad" ltr placeholder="۰۹۱۲ ۱۲۳ ۴۵۶۷" />
          <Field icon={Gift} label={t.contacts.giftIdeas} value={f.gift_ideas} onChangeText={(v) => set("gift_ideas", v)} multiline maxLength={4000} />
          <Field icon={NotebookPen} label={t.contacts.notes} value={f.notes} onChangeText={(v) => set("notes", v)} multiline maxLength={4000} />
        </Section>
      </ScrollView>

      {/* save stays in reach however long the form scrolls */}
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.md + insets.bottom, gap: space.sm, backgroundColor: c.card, borderTopWidth: 1, borderColor: c.border }}>
        <Notice text={err} />
        <Button title={t.common.save} loading={busy} onPress={save} />
      </View>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <SectionTitle>{title}</SectionTitle>
      <Card>{children}</Card>
    </View>
  );
}
