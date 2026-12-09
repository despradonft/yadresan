import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { addDays, gregorianToJalali, jalaliMonthLength, jalaliToGregorian, nextBirthday, occasionsAhead } from "@/core/index.ts";
import * as contacts from "@/services/contacts.service";
import { fa, jalaliText, useScreenData } from "~/lib/data";
import { t } from "~/lib/i18n";
import { loadPeople } from "~/lib/people";
import { PersonRow } from "~/person-row";
import { useColors } from "~/theme";
import { Card, Loading, Notice, Row, T } from "~/ui";

const WEEK = ["ش", "ی", "د", "س", "چ", "پ", "ج"]; // Saturday first, as in Iran

export default function Calendar() {
  const c = useColors();
  const { data, error } = useScreenData(() => loadPeople());
  const [shift, setShift] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  const month = useMemo(() => {
    if (!data) return null;
    const now = gregorianToJalali(data.from);
    const m0 = now.m - 1 + shift;
    const y = now.y + Math.floor(m0 / 12), m = ((m0 % 12) + 12) % 12 + 1;
    const len = jalaliMonthLength(y, m);
    const first = jalaliToGregorian({ y, m, d: 1 });
    const lead = (new Date(Date.UTC(first.y, first.m - 1, first.d)).getUTCDay() + 1) % 7; // columns before day 1
    const byDay = new Map<number, typeof data.people>();
    for (const p of data.people) {
      const nb = nextBirthday(contacts.toBirthDate(p.item), first);
      const j = gregorianToJalali(nb.date);
      if (j.y === y && j.m === m) byDay.set(j.d, [...(byDay.get(j.d) ?? []), { ...p, next: { ...p.next, age: nb.age } }]);
    }
    const occ = new Map<number, string[]>();
    for (const o of occasionsAhead(first, len).filter((x) => !x.occasion.personal)) {
      const d = gregorianToJalali(o.date).d;
      occ.set(d, [...(occ.get(d) ?? []), o.occasion.fa]);
    }
    return { y, m, len, first, lead, byDay, occ, today: shift === 0 ? now.d : null };
  }, [data, shift]);

  if (!data || !month) return error ? <View style={{ padding: 16 }}><Notice text={error} /></View> : <Loading />;
  const cells = [...Array(month.lead).fill(0), ...Array.from({ length: month.len }, (_, i) => i + 1)];
  const day = picked ?? month.today;
  const list = day ? month.byDay.get(day) ?? [] : [...month.byDay.entries()].sort((a, b) => a[0] - b[0]).flatMap(([, v]) => v);
  const move = (n: number) => { setShift((s) => s + n); setPicked(null); };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}>
        <Row style={{ justifyContent: "space-between" }}>
          {/* RTL: the first child sits on the right, so "previous month" points right */}
          <Pressable accessibilityRole="button" accessibilityLabel={t.calendarPage.prevMonth} onPress={() => move(-1)} hitSlop={8} style={{ padding: 8 }}><ChevronRight color={c.text} /></Pressable>
          <Pressable onPress={() => move(-shift)} accessibilityRole="button" accessibilityLabel={t.calendarPage.today}>
            <T w="black" size={20}>{t.jalaliMonths[month.m - 1]} {fa(month.y)}</T>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t.calendarPage.nextMonth} onPress={() => move(1)} hitSlop={8} style={{ padding: 8 }}><ChevronLeft color={c.text} /></Pressable>
        </Row>

        <Card style={{ padding: 8, gap: 4 }}>
          <View style={{ flexDirection: "row" }}>
            {WEEK.map((w) => <T key={w} size={12} color={c.mutedText} style={{ flex: 1, textAlign: "center" }}>{w}</T>)}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {cells.map((d, i) => {
              const people = d ? month.byDay.get(d) : undefined;
              const holiday = d ? month.occ.has(d) : false;
              const on = d === day;
              return (
                <View key={i} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 2 }}>
                  {d > 0 && (
                    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setPicked(d)}
                      accessibilityLabel={`${fa(d)} ${t.jalaliMonths[month.m - 1]}${people ? `، ${fa(people.length)} ${t.calendarPage.birthdays}` : ""}`}
                      style={{ flex: 1, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.primary : d === month.today ? c.accent : "transparent" }}>
                      <T w={people ? "bold" : "regular"} color={on ? c.primaryText : (i % 7 === 6 ? c.danger : c.text)}>{fa(d)}</T>
                      <View style={{ flexDirection: "row", gap: 2, height: 5 }}>
                        {people && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: on ? c.primaryText : c.primary }} />}
                        {holiday && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.celebrate }} />}
                      </View>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        </Card>

        <Card style={{ gap: 4 }}>
          <T w="bold" size={16}>{day ? jalaliText(addDays(month.first, day - 1)) : t.calendarPage.monthList}</T>
          {day && (month.occ.get(day) ?? []).map((o) => <T key={o} color={c.mutedText}>{o}</T>)}
          {list.map((p) => <PersonRow key={p.item.id} p={p} photo={p.item.avatar_path ? data.photos.get(p.item.avatar_path) : null} />)}
          {!list.length && !(day && month.occ.has(day)) && <T color={c.mutedText}>{day ? t.calendarPage.dayEmpty : t.calendarPage.monthEmpty}</T>}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
