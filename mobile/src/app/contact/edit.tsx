import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { gregorianToJalali, normalizeIranMobile } from "@/core/index.ts";
import { maxDayOf } from "@/lib/format";
import * as contacts from "@/services/contacts.service";
import { GENDERS, RELATIONS, type CalendarType, type ContactInput, type Gender, type Relation } from "@/types/domain";
import { fa, getProfile, today } from "~/lib/data";
import { t } from "~/lib/i18n";
import { syncReminders } from "~/lib/reminders";
import { supabase } from "~/lib/supabase";
import { useColors } from "~/theme";
import { Button, Chip, Field, Loading, Notice, Row, T } from "~/ui";

const latin = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const orNull = (s: string) => s.trim() || null;

type Form = { full_name: string; nickname: string; gender: Gender; relation: Relation; birth_calendar: CalendarType; year: string; month: number; day: string; phone: string; gift_ideas: string; notes: string };

export default function EditContact() {
  const c = useColors();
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
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Field label={t.contacts.fullName} value={f.full_name} onChangeText={(v) => set("full_name", v)} maxLength={120} autoFocus={!id} />
        <Field label={`${t.contacts.nickname} (${t.common.optional})`} value={f.nickname} onChangeText={(v) => set("nickname", v)} maxLength={60} />

        <View style={{ gap: 8 }}>
          <T w="medium" size={14}>{t.contacts.birthDate}</T>
          <Row style={{ gap: 8 }}>
            {(["jalali", "gregorian"] as const).map((k) => <Chip key={k} label={t.calendars[k]} on={f.birth_calendar === k} onPress={() => set("birth_calendar", k)} />)}
          </Row>
          <Row style={{ alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}><Field label={t.contacts.day} value={f.day} onChangeText={(v) => set("day", v)} keyboardType="number-pad" maxLength={2} ltr /></View>
            <View style={{ flex: 1.4 }}><Field label={`${t.contacts.year} (${t.common.optional})`} value={f.year} onChangeText={(v) => set("year", v)} keyboardType="number-pad" maxLength={4} ltr placeholder={f.birth_calendar === "jalali" ? fa(1370) : "1991"} /></View>
          </Row>
          <T size={14} w="medium">{t.contacts.month}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {months.map((m, i) => <Chip key={m} label={m} on={f.month === i + 1} onPress={() => set("month", i + 1)} />)}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <T w="medium" size={14}>{t.contacts.relation}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {RELATIONS.map((r) => <Chip key={r} label={t.relations[r]} on={f.relation === r} onPress={() => set("relation", r)} />)}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <T w="medium" size={14}>{t.contacts.gender}</T>
          <Row style={{ gap: 8, flexWrap: "wrap" }}>
            {GENDERS.map((g) => <Chip key={g} label={t.genders[g]} on={f.gender === g} onPress={() => set("gender", g)} />)}
          </Row>
        </View>

        <Field label={`${t.contacts.phone} (${t.common.optional})`} value={f.phone} onChangeText={(v) => set("phone", v)} keyboardType="phone-pad" ltr placeholder="0912 123 4567" />
        <Field label={t.contacts.giftIdeas} value={f.gift_ideas} onChangeText={(v) => set("gift_ideas", v)} multiline maxLength={4000} />
        <Field label={t.contacts.notes} value={f.notes} onChangeText={(v) => set("notes", v)} multiline maxLength={4000} />

        <Notice text={err} />
        <Button title={t.common.save} loading={busy} onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
